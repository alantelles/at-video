package main

import (
	"crypto/md5"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"io/fs"
	"log"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

const sessionCookieName = "session_token"

var appDisplayName = "AT Video"

var (
	videoExts = map[string]bool{
		".mp4":  true,
		".m4v":  true,
		".webm": true,
		".mkv":  true,
		".mov":  true,
		".avi":  true,
		".ogv":  true,
	}

	imageExts = map[string]bool{
		".jpg":  true,
		".jpeg": true,
		".png":  true,
		".webp": true,
	}

	genericVideoNames = map[string]bool{
		"video":    true,
		"filme":    true,
		"movie":    true,
		"episodio": true,
		"episode":  true,
		"main":     true,
	}
)

type CollectionConfig struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

type Config struct {
	FrontendRoot          string             `json:"frontend_root"`
	CatalogCache          string             `json:"catalog_cache"`
	MetadataDir           string             `json:"metadata_dir"`
	BackupDir             string             `json:"backup_dir,omitempty"`
	TMDBToken             string             `json:"tmdb_token"`
	Port                  string             `json:"port"`
	SecureCookie          bool               `json:"secure_cookie"`
	DisableVideoTranscode bool               `json:"disable_video_transcode"`
	Collections           []CollectionConfig `json:"collections"`
	Users                 []User             `json:"users"`
}

type User struct {
	Username       string   `json:"username"`
	Password       string   `json:"password"`
	Role           string   `json:"role"`
	Theme          string   `json:"theme,omitempty"`
	ShowInProfiles bool     `json:"show_in_profiles,omitempty"`
	Collections    []string `json:"collections"`
}

func normalizeRole(role string) string {
	if strings.EqualFold(strings.TrimSpace(role), "admin") {
		return "admin"
	}
	return "viewer"
}

func isAdmin(user User) bool {
	return normalizeRole(user.Role) == "admin"
}

type VideoItem struct {
	ID               string  `json:"id,omitempty"`
	Title            string  `json:"title"`
	Path             string  `json:"path"`
	Cover            string  `json:"cover,omitempty"`
	TMDBID           int     `json:"tmdb_id,omitempty"`
	Year             string  `json:"year,omitempty"`
	Overview         string  `json:"overview,omitempty"`
	Rating           float64 `json:"rating,omitempty"`
	Backdrop         string  `json:"backdrop,omitempty"`
	MetaChecked      bool    `json:"meta_checked,omitempty"`
	VideoCodec       string  `json:"video_codec,omitempty"`
	Duration         float64 `json:"duration,omitempty"`
	Incompatible     bool    `json:"incompatible,omitempty"`
	ConversionStatus string  `json:"conversion_status,omitempty"` // "", "running", "done", "failed"
	ConversionError  string  `json:"conversion_error,omitempty"`
	BackupPath         string              `json:"backup_path,omitempty"`
	BackupSize         int64               `json:"backup_size,omitempty"`
	ConversionProgress *ConversionProgress `json:"conversion_progress,omitempty"`
}

type Collection struct {
	Name  string      `json:"name"`
	Items []VideoItem `json:"items"`
}

type CatalogResponse struct {
	Username    string                    `json:"username"`
	Role        string                    `json:"role"`
	Theme       string                    `json:"theme,omitempty"`
	UpdatedAt   string                    `json:"updated_at,omitempty"`
	TMDBEnabled bool                      `json:"tmdb_enabled"`
	Collections []Collection              `json:"collections"`
	UserStates  map[string]UserMediaState `json:"user_states,omitempty"`
}

type CatalogCacheFile struct {
	UpdatedAt   time.Time              `json:"updated_at"`
	Collections map[string][]VideoItem `json:"collections"`
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type Server struct {
	cfgMu           sync.RWMutex
	configPath      string
	cfg             Config
	frontendRoot    string
	cachePath       string
	metadataDir     string
	tmdb            *TMDBClient
	collections     map[string]string // nome -> caminho absoluto
	collectionOrder []string

	sessionsMu   sync.RWMutex
	sessionsPath string
	sessions     map[string]SessionEntry

	userStateMu   sync.RWMutex
	userStatePath string
	userState     map[string]map[string]UserMediaState

	catalogMu sync.RWMutex
	catalog   CatalogCacheFile

	rescanMu        sync.Mutex
	metaMu          sync.Mutex
	convertMu       sync.Mutex
	convertProgMu   sync.RWMutex
	convertProgress map[string]ConversionProgress
}

func resolvePath(baseDir, p string) (string, error) {
	if !filepath.IsAbs(p) {
		p = filepath.Join(baseDir, p)
	}
	return filepath.Abs(p)
}

func loadConfig(configPath string) (Config, string, string, string, map[string]string, []string, error) {
	data, err := os.ReadFile(configPath)
	if err != nil {
		return Config{}, "", "", "", nil, nil, err
	}

	var cfg Config
	if err := json.Unmarshal(data, &cfg); err != nil {
		return Config{}, "", "", "", nil, nil, err
	}

	if cfg.Port == "" {
		cfg.Port = "8096"
	}
	if cfg.CatalogCache == "" {
		cfg.CatalogCache = "catalog-cache.json"
	}
	if cfg.MetadataDir == "" {
		cfg.MetadataDir = "metadata"
	}

	baseDir := filepath.Dir(configPath)

	if strings.TrimSpace(cfg.TMDBToken) == "" {
		for _, secretFile := range []string{"tmdb-access-token", "tmdb-apikey"} {
			raw, readErr := os.ReadFile(filepath.Join(baseDir, secretFile))
			if readErr == nil {
				if val := strings.TrimSpace(string(raw)); val != "" {
					cfg.TMDBToken = val
					break
				}
			}
		}
	}

	frontendRoot, err := resolvePath(baseDir, cfg.FrontendRoot)
	if err != nil {
		return Config{}, "", "", "", nil, nil, err
	}

	cachePath, err := resolvePath(baseDir, cfg.CatalogCache)
	if err != nil {
		return Config{}, "", "", "", nil, nil, err
	}

	metadataDir, err := resolvePath(baseDir, cfg.MetadataDir)
	if err != nil {
		return Config{}, "", "", "", nil, nil, err
	}

	collections := make(map[string]string, len(cfg.Collections))
	order := make([]string, 0, len(cfg.Collections))
	for _, c := range cfg.Collections {
		name := strings.TrimSpace(c.Name)
		if name == "" || c.Path == "" {
			continue
		}
		if strings.ContainsAny(name, `/\`) || name == "." || name == ".." {
			return Config{}, "", "", "", nil, nil, errors.New("nome de coleção inválido: " + name)
		}
		absPath, err := resolvePath(baseDir, c.Path)
		if err != nil {
			return Config{}, "", "", "", nil, nil, err
		}
		if _, exists := collections[name]; !exists {
			order = append(order, name)
		}
		collections[name] = absPath
	}

	for i := range cfg.Users {
		cfg.Users[i].Role = normalizeRole(cfg.Users[i].Role)
		if isAdmin(cfg.Users[i]) {
			cfg.Users[i].ShowInProfiles = false
		}
	}

	return cfg, frontendRoot, cachePath, metadataDir, collections, order, nil
}

func newServer(cfg Config, frontendRoot, cachePath string, collections map[string]string, order []string) *Server {
	metadataDir := filepath.Join(filepath.Dir(cachePath), "metadata")
	if cfg.MetadataDir != "" {
		if filepath.IsAbs(cfg.MetadataDir) {
			metadataDir = cfg.MetadataDir
		} else {
			metadataDir = filepath.Join(filepath.Dir(cachePath), cfg.MetadataDir)
		}
	}
	return &Server{
		cfg:             cfg,
		frontendRoot:    frontendRoot,
		cachePath:       cachePath,
		metadataDir:     metadataDir,
		tmdb:            newTMDBClient(cfg.TMDBToken),
		collections:     collections,
		collectionOrder: order,
		sessionsPath:    filepath.Join(filepath.Dir(cachePath), "sessions.json"),
		sessions:        make(map[string]SessionEntry),
		userStatePath:   filepath.Join(filepath.Dir(cachePath), "user-state.json"),
		userState:       make(map[string]map[string]UserMediaState),
		catalog: CatalogCacheFile{
			Collections: make(map[string][]VideoItem),
		},
	}
}

func computeMediaID(mediaPath string) string {
	sum := md5.Sum([]byte(mediaPath))
	return hex.EncodeToString(sum[:5])
}

func (s *Server) loadCatalogCache() error {
	data, err := os.ReadFile(s.cachePath)
	if err != nil {
		return err
	}

	var cache CatalogCacheFile
	if err := json.Unmarshal(data, &cache); err != nil {
		return err
	}
	if cache.Collections == nil {
		cache.Collections = make(map[string][]VideoItem)
	}
	for colName, items := range cache.Collections {
		for i := range items {
			if items[i].ID == "" && items[i].Path != "" {
				items[i].ID = computeMediaID(items[i].Path)
			}
		}
		cache.Collections[colName] = items
	}

	s.catalogMu.Lock()
	s.catalog = cache
	s.catalogMu.Unlock()
	return nil
}

func (s *Server) saveCatalogCache(cache CatalogCacheFile) error {
	if err := os.MkdirAll(filepath.Dir(s.cachePath), 0o755); err != nil {
		return err
	}

	data, err := json.MarshalIndent(cache, "", "  ")
	if err != nil {
		return err
	}

	tmpPath := s.cachePath + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0o644); err != nil {
		return err
	}
	return os.Rename(tmpPath, s.cachePath)
}

func (s *Server) rescanAll() (CatalogCacheFile, error) {
	s.rescanMu.Lock()
	defer s.rescanMu.Unlock()

	// Preserva metadados já obtidos (TMDB) e estado de conversão/compatibilidade por caminho do arquivo
	prevByPath := make(map[string]VideoItem)
	s.catalogMu.RLock()
	for _, items := range s.catalog.Collections {
		for _, it := range items {
			if it.TMDBID != 0 || it.MetaChecked || it.VideoCodec != "" || it.Incompatible || it.BackupPath != "" || it.ConversionStatus != "" || strings.HasPrefix(it.Cover, "/metadata/") {
				prevByPath[it.Path] = it
			}
		}
	}
	s.catalogMu.RUnlock()

	s.cfgMu.RLock()
	colOrder := append([]string(nil), s.collectionOrder...)
	colRoots := make(map[string]string, len(s.collections))
	for k, v := range s.collections {
		colRoots[k] = v
	}
	s.cfgMu.RUnlock()

	newCols := make(map[string][]VideoItem, len(colOrder))
	totalVideos := 0
	totalProbed := 0
	totalIncompatible := 0
	totalThumbs := 0
	for _, name := range colOrder {
		root := colRoots[name]
		items, err := scanCollectionDir(name, root)
		if err != nil {
			log.Printf("[rescan] erro ao escanear coleção %q (%s): %v", name, root, err)
			newCols[name] = []VideoItem{}
			continue
		}
		colProbed := 0
		colIncompatible := 0
		colThumbs := 0
		for i := range items {
			if prev, ok := prevByPath[items[i].Path]; ok {
				items[i].TMDBID = prev.TMDBID
				items[i].Year = prev.Year
				items[i].Overview = prev.Overview
				items[i].Rating = prev.Rating
				items[i].Backdrop = prev.Backdrop
				items[i].MetaChecked = prev.MetaChecked
				if prev.TMDBID != 0 && prev.Title != "" {
					items[i].Title = prev.Title
				}
				if strings.HasPrefix(prev.Cover, "/metadata/") {
					items[i].Cover = prev.Cover
				}
				items[i].VideoCodec = prev.VideoCodec
				items[i].Duration = prev.Duration
				items[i].Incompatible = prev.Incompatible
				items[i].ConversionStatus = prev.ConversionStatus
				items[i].ConversionError = prev.ConversionError
				items[i].BackupPath = prev.BackupPath
				items[i].BackupSize = prev.BackupSize
			}
			if items[i].VideoCodec == "" || (items[i].Duration == 0 && items[i].VideoCodec != "avi") {
				s.probeCompatibilityForItem(&items[i])
				colProbed++
			}
			if items[i].Cover == "" {
				if s.ensureThumbnailForItem(&items[i]) {
					colThumbs++
				}
			}
			if items[i].Incompatible {
				colIncompatible++
			}
		}
		totalVideos += len(items)
		totalProbed += colProbed
		totalIncompatible += colIncompatible
		totalThumbs += colThumbs
		log.Printf("[rescan] coleção %q: %d vídeo(s), %d analisado(s) com ffprobe, %d incompatível(is), %d thumbnail(s) gerado(s)", name, len(items), colProbed, colIncompatible, colThumbs)
		newCols[name] = items
	}
	log.Printf("[rescan] concluído: %d vídeo(s), %d analisado(s), %d incompatível(is), %d thumbnail(s) gerado(s)", totalVideos, totalProbed, totalIncompatible, totalThumbs)

	cache := CatalogCacheFile{
		UpdatedAt:   time.Now().UTC(),
		Collections: newCols,
	}

	if err := s.saveCatalogCache(cache); err != nil {
		log.Printf("aviso: falha ao persistir cache em %q: %v", s.cachePath, err)
	}

	s.catalogMu.Lock()
	s.catalog = cache
	s.catalogMu.Unlock()

	return cache, nil
}

func (s *Server) initCatalog() {
	if err := s.loadCatalogCache(); err == nil {
		s.catalogMu.RLock()
		n := len(s.catalog.Collections)
		updated := s.catalog.UpdatedAt
		s.catalogMu.RUnlock()
		log.Printf("Cache carregado de %s (%d coleções, atualizado em %s)", s.cachePath, n, updated.Format(time.RFC3339))
		return
	} else if !errors.Is(err, os.ErrNotExist) {
		log.Printf("aviso: cache inválido em %s (%v), executando nova varredura...", s.cachePath, err)
	} else {
		log.Printf("Cache não encontrado em %s, executando varredura inicial...", s.cachePath)
	}

	cache, _ := s.rescanAll()
	log.Printf("Varredura inicial concluída (%d coleções).", len(cache.Collections))
}

func generateToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func (s *Server) isHTTPS(r *http.Request) bool {
	if s.cfg.SecureCookie || r.TLS != nil {
		return true
	}
	proto := r.Header.Get("X-Forwarded-Proto")
	return strings.EqualFold(strings.TrimSpace(proto), "https")
}

func (s *Server) getSessionUser(r *http.Request) (User, string, bool) {
	cookie, err := r.Cookie(sessionCookieName)
	if err != nil || cookie.Value == "" {
		return User{}, "", false
	}

	now := time.Now().UTC()
	s.sessionsMu.RLock()
	entry, ok := s.sessions[cookie.Value]
	s.sessionsMu.RUnlock()
	if !ok {
		return User{}, "", false
	}
	if !entry.ExpiresAt.After(now) {
		s.sessionsMu.Lock()
		if cur, exists := s.sessions[cookie.Value]; exists && !cur.ExpiresAt.After(now) {
			delete(s.sessions, cookie.Value)
			s.saveSessionsLocked()
		}
		s.sessionsMu.Unlock()
		return User{}, "", false
	}
	return entry.User, cookie.Value, true
}

func userHasCollection(user User, collection string) bool {
	for _, c := range user.Collections {
		if c == collection {
			return true
		}
	}
	return false
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	var req LoginRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}

	var matched User
	found := false
	s.cfgMu.RLock()
	for i := range s.cfg.Users {
		u := &s.cfg.Users[i]
		userMatch := subtle.ConstantTimeCompare([]byte(u.Username), []byte(req.Username)) == 1
		passMatch := subtle.ConstantTimeCompare([]byte(u.Password), []byte(req.Password)) == 1
		if userMatch && passMatch {
			matched = *u
			matched.Role = normalizeRole(matched.Role)
			matched.Collections = append([]string(nil), u.Collections...)
			found = true
			break
		}
	}
	s.cfgMu.RUnlock()

	if !found {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Usuário ou senha inválidos"})
		return
	}

	token, err := generateToken()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Erro ao criar sessão"})
		return
	}

	expiresAt := time.Now().UTC().Add(sessionTTL)
	s.sessionsMu.Lock()
	s.sessions[token] = SessionEntry{
		User:      matched,
		ExpiresAt: expiresAt,
	}
	s.saveSessionsLocked()
	s.sessionsMu.Unlock()

	s.setSessionCookie(w, r, token, expiresAt)

	if !isAdmin(matched) {
		tokens := append(readProfileTokens(r), token)
		s.writeProfileTokens(w, r, tokens)
	}

	writeJSON(w, http.StatusOK, map[string]string{
		"username": matched.Username,
		"role":     matched.Role,
	})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	if _, token, ok := s.getSessionUser(r); ok {
		s.sessionsMu.Lock()
		delete(s.sessions, token)
		s.saveSessionsLocked()
		s.sessionsMu.Unlock()

		existing := readProfileTokens(r)
		if len(existing) > 0 {
			filtered := make([]string, 0, len(existing))
			for _, t := range existing {
				if t != token {
					filtered = append(filtered, t)
				}
			}
			s.writeProfileTokens(w, r, filtered)
		}
	}

	s.clearSessionCookie(w, r)

	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func encodeMediaURL(collectionName, relPathInsideCollection string) string {
	slashPath := filepath.ToSlash(relPathInsideCollection)
	parts := strings.Split(slashPath, "/")
	escaped := make([]string, 0, len(parts)+1)
	escaped = append(escaped, url.PathEscape(collectionName))
	for _, part := range parts {
		if part == "" || part == "." {
			continue
		}
		escaped = append(escaped, url.PathEscape(part))
	}
	return "/media/" + strings.Join(escaped, "/")
}

func findCoverForVideo(videoName string, images []string, videoCountInDir int) string {
	if len(images) == 0 {
		return ""
	}

	videoBase := strings.ToLower(strings.TrimSuffix(videoName, filepath.Ext(videoName)))
	var coverMatch, posterMatch string

	for _, img := range images {
		imgBase := strings.ToLower(strings.TrimSuffix(img, filepath.Ext(img)))
		if imgBase == videoBase {
			return img
		}
		if imgBase == "cover" && coverMatch == "" {
			coverMatch = img
		}
		if imgBase == "poster" && posterMatch == "" {
			posterMatch = img
		}
	}

	if coverMatch != "" {
		return coverMatch
	}
	if posterMatch != "" {
		return posterMatch
	}
	if videoCountInDir == 1 {
		return images[0]
	}
	return ""
}

func deriveTitle(videoPath, collectionRoot string) string {
	fileName := filepath.Base(videoPath)
	base := strings.TrimSuffix(fileName, filepath.Ext(fileName))
	if genericVideoNames[strings.ToLower(strings.TrimSpace(base))] {
		parent := filepath.Dir(videoPath)
		if parent != collectionRoot && parent != "." && parent != string(filepath.Separator) {
			return filepath.Base(parent)
		}
	}
	return base
}

func scanCollectionDir(collectionName, collectionRoot string) ([]VideoItem, error) {
	info, err := os.Stat(collectionRoot)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []VideoItem{}, nil
		}
		return nil, err
	}
	if !info.IsDir() {
		return []VideoItem{}, nil
	}

	type dirContent struct {
		videos []string
		images []string
	}
	dirs := make(map[string]*dirContent)

	err = filepath.WalkDir(collectionRoot, func(p string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return nil
		}
		if d.IsDir() {
			return nil
		}
		if strings.HasPrefix(d.Name(), ".") {
			return nil
		}

		ext := strings.ToLower(filepath.Ext(d.Name()))
		dir := filepath.Dir(p)
		if videoExts[ext] {
			if dirs[dir] == nil {
				dirs[dir] = &dirContent{}
			}
			dirs[dir].videos = append(dirs[dir].videos, d.Name())
		} else if imageExts[ext] {
			if dirs[dir] == nil {
				dirs[dir] = &dirContent{}
			}
			dirs[dir].images = append(dirs[dir].images, d.Name())
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	items := make([]VideoItem, 0)
	for dir, content := range dirs {
		if len(content.videos) == 0 {
			continue
		}
		sort.Strings(content.videos)
		sort.Strings(content.images)

		for _, vid := range content.videos {
			fullVidPath := filepath.Join(dir, vid)
			relVidPath, err := filepath.Rel(collectionRoot, fullVidPath)
			if err != nil {
				continue
			}

			mediaPath := encodeMediaURL(collectionName, relVidPath)
			item := VideoItem{
				ID:    computeMediaID(mediaPath),
				Title: deriveTitle(fullVidPath, collectionRoot),
				Path:  mediaPath,
			}

			if coverName := findCoverForVideo(vid, content.images, len(content.videos)); coverName != "" {
				fullCoverPath := filepath.Join(dir, coverName)
				if relCoverPath, err := filepath.Rel(collectionRoot, fullCoverPath); err == nil {
					item.Cover = encodeMediaURL(collectionName, relCoverPath)
				}
			}

			items = append(items, item)
		}
	}

	sort.Slice(items, func(i, j int) bool {
		return strings.ToLower(items[i].Title) < strings.ToLower(items[j].Title)
	})

	return items, nil
}

func (s *Server) handleCatalog(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	user, _, ok := s.getSessionUser(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Não autenticado"})
		return
	}

	s.cfgMu.RLock()
	validCols := make(map[string]bool, len(s.collections))
	for k := range s.collections {
		validCols[k] = true
	}
	s.cfgMu.RUnlock()

	s.catalogMu.RLock()
	updatedAt := ""
	if !s.catalog.UpdatedAt.IsZero() {
		updatedAt = s.catalog.UpdatedAt.Format(time.RFC3339)
	}
	collections := make([]Collection, 0, len(user.Collections))
	for _, colName := range user.Collections {
		if !validCols[colName] {
			continue
		}
		cached := s.catalog.Collections[colName]
		var items []VideoItem
		if !isAdmin(user) {
			items = make([]VideoItem, 0, len(cached))
			for _, it := range cached {
				if it.Incompatible {
					continue
				}
				it.BackupPath = ""
				it.BackupSize = 0
				it.ConversionError = ""
				it.ConversionStatus = ""
				it.ConversionProgress = nil
				items = append(items, it)
			}
		} else {
			items = make([]VideoItem, len(cached))
			copy(items, cached)
			for i := range items {
				if items[i].ID == "" && items[i].Path != "" {
					items[i].ID = computeMediaID(items[i].Path)
				}
				if p, ok := s.getConversionProgress(items[i].Path); ok {
					pCopy := p
					items[i].ConversionProgress = &pCopy
				} else {
					items[i].ConversionProgress = nil
				}
			}
		}
		collections = append(collections, Collection{
			Name:  colName,
			Items: items,
		})
	}
	s.catalogMu.RUnlock()

	writeJSON(w, http.StatusOK, CatalogResponse{
		Username:    user.Username,
		Role:        normalizeRole(user.Role),
		Theme:       normalizeTheme(user.Theme),
		UpdatedAt:   updatedAt,
		TMDBEnabled: s.tmdb != nil,
		Collections: collections,
		UserStates:  s.getUserStatesCopy(user.Username),
	})
}

func (s *Server) handleRescan(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	user, _, ok := s.getSessionUser(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Não autenticado"})
		return
	}
	if !isAdmin(user) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Apenas administradores podem atualizar as coleções"})
		return
	}

	log.Printf("[rescan] iniciado por %q", user.Username)
	cache, err := s.rescanAll()
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao atualizar catálogo"})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":          true,
		"updated_at":  cache.UpdatedAt.Format(time.RFC3339),
		"collections": len(cache.Collections),
	})
}

// validateMediaURI valida /media/<coleção>/<caminho> e retorna (coleção, caminho relativo na coleção, ok).
func validateMediaURI(rawURI string) (string, string, bool) {
	if rawURI == "" {
		return "", "", false
	}

	if idx := strings.IndexByte(rawURI, '?'); idx >= 0 {
		rawURI = rawURI[:idx]
	}

	unescaped, err := url.PathUnescape(rawURI)
	if err != nil {
		return "", "", false
	}

	if strings.ContainsRune(unescaped, 0) || strings.ContainsRune(unescaped, '\\') {
		return "", "", false
	}

	if !strings.HasPrefix(unescaped, "/media/") {
		return "", "", false
	}

	cleaned := path.Clean(unescaped)
	if !strings.HasPrefix(cleaned, "/media/") {
		return "", "", false
	}

	rel := strings.TrimPrefix(cleaned, "/media/")
	if rel == "" || rel == "." {
		return "", "", false
	}

	parts := strings.Split(rel, "/")
	if len(parts) < 2 {
		return "", "", false
	}
	for _, part := range parts {
		if part == "" || part == "." || part == ".." {
			return "", "", false
		}
	}

	return parts[0], strings.Join(parts[1:], "/"), true
}

func (s *Server) authorizeMediaRequest(r *http.Request, rawURI string) (string, string, int) {
	user, _, ok := s.getSessionUser(r)
	if !ok {
		return "", "", http.StatusUnauthorized
	}

	collection, relInside, ok := validateMediaURI(rawURI)
	if !ok {
		return "", "", http.StatusForbidden
	}

	if !userHasCollection(user, collection) {
		return "", "", http.StatusForbidden
	}

	s.cfgMu.RLock()
	colRoot, exists := s.collections[collection]
	s.cfgMu.RUnlock()
	if !exists {
		return "", "", http.StatusNotFound
	}

	return colRoot, relInside, http.StatusOK
}

func (s *Server) handleAuth(w http.ResponseWriter, r *http.Request) {
	origURI := r.Header.Get("X-Original-URI")
	_, _, status := s.authorizeMediaRequest(r, origURI)
	w.WriteHeader(status)
}

func (s *Server) handleMedia(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "Método não permitido", http.StatusMethodNotAllowed)
		return
	}

	colRoot, relInside, status := s.authorizeMediaRequest(r, r.URL.RequestURI())
	if status != http.StatusOK {
		http.Error(w, http.StatusText(status), status)
		return
	}

	targetPath := filepath.Join(colRoot, filepath.FromSlash(relInside))
	absTarget, err := filepath.Abs(targetPath)
	if err != nil {
		http.Error(w, "Acesso negado", http.StatusForbidden)
		return
	}

	rootPrefix := colRoot
	if !strings.HasSuffix(rootPrefix, string(filepath.Separator)) {
		rootPrefix += string(filepath.Separator)
	}
	if !strings.HasPrefix(absTarget, rootPrefix) {
		http.Error(w, "Acesso negado", http.StatusForbidden)
		return
	}

	realRoot, errRoot := filepath.EvalSymlinks(colRoot)
	realTarget, errTarget := filepath.EvalSymlinks(absTarget)
	if errRoot == nil && errTarget == nil {
		realPrefix := realRoot
		if !strings.HasSuffix(realPrefix, string(filepath.Separator)) {
			realPrefix += string(filepath.Separator)
		}
		if !strings.HasPrefix(realTarget, realPrefix) {
			http.Error(w, "Acesso negado", http.StatusForbidden)
			return
		}
		absTarget = realTarget
	}

	info, err := os.Stat(absTarget)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	http.ServeFile(w, r, absTarget)
}

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/login", s.handleLogin)
	mux.HandleFunc("/api/logout", s.handleLogout)
	mux.HandleFunc("/api/profiles", s.handleProfiles)
	mux.HandleFunc("/api/profiles/select", s.handleProfileSelect)
	mux.HandleFunc("/api/user/state", s.handleUserState)
	mux.HandleFunc("/api/user/theme", s.handleUserTheme)
	mux.HandleFunc("/api/catalog", s.handleCatalog)
	mux.HandleFunc("/api/rescan", s.handleRescan)
	mux.HandleFunc("/api/admin/users", s.handleAdminUsers)
	mux.HandleFunc("/api/admin/users/", s.handleAdminUserByName)
	mux.HandleFunc("/api/admin/collections", s.handleAdminCollections)
	mux.HandleFunc("/api/admin/collections/", s.handleAdminCollectionByName)
	mux.HandleFunc("/api/admin/settings", s.handleAdminSettings)
	mux.HandleFunc("/api/admin/media/convert", s.handleAdminMediaConvert)
	mux.HandleFunc("/api/admin/media/progress", s.handleAdminMediaProgress)
	mux.HandleFunc("/api/admin/media/backup", s.handleAdminMediaBackupDelete)
	mux.HandleFunc("/api/metadata/enrich", s.handleMetadataEnrich)
	mux.HandleFunc("/api/metadata/search", s.handleMetadataSearch)
	mux.HandleFunc("/api/metadata/select", s.handleMetadataSelect)
	mux.HandleFunc("/api/media/tracks", s.handleMediaTracks)
	mux.HandleFunc("/api/media/subtitle", s.handleMediaSubtitle)
	mux.HandleFunc("/api/media/stream", s.handleMediaStream)
	mux.HandleFunc("/metadata/", s.handleMetadataFile)
	mux.HandleFunc("/_auth", s.handleAuth)
	mux.Handle("/media/", http.HandlerFunc(s.handleMedia))
	fileServer := http.FileServer(http.Dir(s.frontendRoot))
	mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		fileServer.ServeHTTP(w, r)
	}))
	return mux
}

func main() {
	configPath := flag.String("config", "config.json", "Caminho para o arquivo config.json")
	portOverride := flag.String("port", "", "Porta HTTP para o servidor (sobrescreve o valor de config.json)")
	doRescan := flag.Bool("rescan", false, "Executa o reescan das coleções (preservando metadados do cache) e encerra")
	doExtractSubs := flag.Bool("extract-subtitles", false, "Extrai legendas embutidas das coleções para o cache e encerra")
	subCollection := flag.String("collection", "", "Filtra uma coleção específica ao usar -extract-subtitles")
	flag.Parse()

	cfg, frontendRoot, cachePath, metadataDir, collections, order, err := loadConfig(*configPath)
	if err != nil {
		log.Fatalf("erro ao carregar configuração %q: %v", *configPath, err)
	}
	if p := strings.TrimSpace(*portOverride); p != "" {
		cfg.Port = strings.TrimPrefix(p, ":")
	}

	absConfigPath, err := filepath.Abs(*configPath)
	if err != nil {
		absConfigPath = *configPath
	}

	srv := newServer(cfg, frontendRoot, cachePath, collections, order)
	srv.configPath = absConfigPath
	srv.metadataDir = metadataDir

	if *doRescan {
		if err := srv.loadCatalogCache(); err != nil && !errors.Is(err, os.ErrNotExist) {
			log.Printf("aviso: cache anterior inválido em %s (%v), recriando do zero...", cachePath, err)
		}
		cache, err := srv.rescanAll()
		if err != nil {
			log.Fatalf("erro ao reescanear coleções: %v", err)
		}
		log.Printf("Reescan concluído (%d coleções).", len(cache.Collections))
		if !*doExtractSubs {
			return
		}
	}

	if *doExtractSubs {
		if !*doRescan {
			srv.initCatalog()
	srv.loadSessions()
	srv.loadUserState()
		}
		checked, extracted, skipped, failed := srv.extractAllSubtitles(strings.TrimSpace(*subCollection))
		log.Printf("Extração de legendas concluída: %d vídeo(s), %d extraída(s), %d já em cache, %d erro(s).", checked, extracted, skipped, failed)
		return
	}

	srv.initCatalog()
	srv.loadSessions()
	srv.loadUserState()

	addr := ":" + cfg.Port
	log.Printf("%s iniciado em http://localhost%s", appDisplayName, addr)
	log.Printf("Frontend root: %s", frontendRoot)
	log.Printf("Metadata dir: %s (TMDB ativo: %v)", metadataDir, srv.tmdb != nil)
	log.Printf("Coleções carregadas (%d): %s", len(order), strings.Join(order, ", "))

	httpServer := &http.Server{
		Addr:              addr,
		Handler:           srv.routes(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("erro no servidor: %v", err)
	}
}
