package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var (
	reYearParen   = regexp.MustCompile(`[\(\[]\s*((?:19|20)\d{2})\s*[\)\]]`)
	reYearPlain   = regexp.MustCompile(`\b((?:19|20)\d{2})\b`)
	reReleaseTags = regexp.MustCompile(`(?i)(?:^|\s|\(|\[)(2160p|1080p|720p|480p|4k|uhd|hdr10?|web-?dl|webrip|bluray|blu-ray|bdrip|brrip|dvdrip|hdrip|hdts|camrip|ts|x264|x265|h\.?264|h\.?265|hevc|xvid|divx|dual|audio|áudio|dublado|legendado|nacional|ac3|aac|dts|mp3|5\.1|2\.0|7\.1|10bit|remux|proper|repack|extended|unrated|director'?s?\s*cut|www\.\S+|by\s*-)`)
	reMultiSpace  = regexp.MustCompile(`\s+`)
)

type tmdbSearchResponse struct {
	Results []tmdbMovieResult `json:"results"`
}

type tmdbMovieResult struct {
	ID            int     `json:"id"`
	Title         string  `json:"title"`
	OriginalTitle string  `json:"original_title"`
	ReleaseDate   string  `json:"release_date"`
	Overview      string  `json:"overview"`
	VoteAverage   float64 `json:"vote_average"`
	PosterPath    string  `json:"poster_path"`
	BackdropPath  string  `json:"backdrop_path"`
}

type MetadataSearchResult struct {
	ID            int     `json:"id"`
	Title         string  `json:"title"`
	OriginalTitle string  `json:"original_title,omitempty"`
	Year          string  `json:"year,omitempty"`
	Overview      string  `json:"overview,omitempty"`
	Rating        float64 `json:"rating,omitempty"`
	PosterPath    string  `json:"poster_path,omitempty"`
	BackdropPath  string  `json:"backdrop_path,omitempty"`
}

type SelectMetadataRequest struct {
	Collection   string  `json:"collection"`
	Path         string  `json:"path"`
	TMDBID       int     `json:"tmdb_id"`
	Title        string  `json:"title"`
	Year         string  `json:"year"`
	Overview     string  `json:"overview"`
	Rating       float64 `json:"rating"`
	PosterPath   string  `json:"poster_path"`
	BackdropPath string  `json:"backdrop_path"`
}

type TMDBClient struct {
	token   string
	baseURL string
	imgBase string
	httpCli *http.Client
}

func newTMDBClient(token string) *TMDBClient {
	token = strings.TrimSpace(token)
	if token == "" {
		return nil
	}
	return &TMDBClient{
		token:   token,
		baseURL: "https://api.themoviedb.org/3",
		imgBase: "https://image.tmdb.org/t/p",
		httpCli: &http.Client{Timeout: 15 * time.Second},
	}
}

func (c *TMDBClient) isV3Key() bool {
	return !strings.Contains(c.token, ".") && len(c.token) <= 40
}

func cleanTitleForSearch(raw string) (string, string) {
	s := strings.ReplaceAll(raw, ".", " ")
	s = strings.ReplaceAll(s, "_", " ")
	s = strings.TrimSpace(s)

	var year string
	if m := reYearParen.FindStringSubmatchIndex(s); m != nil {
		year = s[m[2]:m[3]]
		// Corta tudo a partir do parêntese do ano se houver texto antes
		if strings.TrimSpace(s[:m[0]]) != "" {
			s = s[:m[0]]
		} else {
			s = s[m[1]:]
		}
	}

	if loc := reReleaseTags.FindStringIndex(s); loc != nil && loc[0] > 0 {
		s = s[:loc[0]]
	}

	if year == "" {
		matches := reYearPlain.FindAllStringSubmatchIndex(s, -1)
		if len(matches) > 0 {
			// Pega a última ocorrência quando há texto antes (ex.: "Blade Runner 2049 2017")
			last := matches[len(matches)-1]
			if strings.TrimSpace(s[:last[0]]) != "" {
				year = s[last[2]:last[3]]
				s = s[:last[0]]
			}
		}
	}

	s = strings.Trim(s, " -–—_()[]")
	s = reMultiSpace.ReplaceAllString(s, " ")
	s = strings.TrimSpace(s)

	if s == "" {
		fallback := strings.ReplaceAll(raw, ".", " ")
		fallback = strings.ReplaceAll(fallback, "_", " ")
		return strings.TrimSpace(reMultiSpace.ReplaceAllString(fallback, " ")), year
	}

	return s, year
}

func extractYear(releaseDate string) string {
	if len(releaseDate) >= 4 {
		return releaseDate[:4]
	}
	return ""
}

func (c *TMDBClient) searchMovie(ctx context.Context, query, year string) ([]MetadataSearchResult, error) {
	params := url.Values{}
	params.Set("query", query)
	params.Set("language", "pt-BR")
	params.Set("include_adult", "false")
	if year != "" {
		params.Set("year", year)
	}
	if c.isV3Key() {
		params.Set("api_key", c.token)
	}

	endpoint := c.baseURL + "/search/movie?" + params.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	if !c.isV3Key() {
		req.Header.Set("Authorization", "Bearer "+c.token)
	}

	resp, err := c.httpCli.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("TMDB HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var parsed tmdbSearchResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return nil, err
	}

	limit := len(parsed.Results)
	if limit > 8 {
		limit = 8
	}

	results := make([]MetadataSearchResult, 0, limit)
	for _, r := range parsed.Results[:limit] {
		results = append(results, MetadataSearchResult{
			ID:            r.ID,
			Title:         r.Title,
			OriginalTitle: r.OriginalTitle,
			Year:          extractYear(r.ReleaseDate),
			Overview:      r.Overview,
			Rating:        r.VoteAverage,
			PosterPath:    r.PosterPath,
			BackdropPath:  r.BackdropPath,
		})
	}
	return results, nil
}

func safeImageExt(tmdbPath string) string {
	ext := strings.ToLower(filepath.Ext(tmdbPath))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp":
		return ext
	default:
		return ".jpg"
	}
}

func (c *TMDBClient) downloadImage(ctx context.Context, size, tmdbPath, destDir, destName string) (string, error) {
	if tmdbPath == "" {
		return "", nil
	}
	if !strings.HasPrefix(tmdbPath, "/") {
		tmdbPath = "/" + tmdbPath
	}
	if err := os.MkdirAll(destDir, 0o755); err != nil {
		return "", err
	}

	fullDest := filepath.Join(destDir, destName)
	if info, err := os.Stat(fullDest); err == nil && info.Size() > 0 {
		return "/metadata/" + destName, nil
	}

	imgURL := c.imgBase + "/" + size + tmdbPath
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, imgURL, nil)
	if err != nil {
		return "", err
	}

	resp, err := c.httpCli.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("falha ao baixar imagem (%d): %s", resp.StatusCode, imgURL)
	}

	tmpPath := fullDest + ".tmp"
	f, err := os.Create(tmpPath)
	if err != nil {
		return "", err
	}
	_, copyErr := io.Copy(f, io.LimitReader(resp.Body, 10*1024*1024))
	closeErr := f.Close()
	if copyErr != nil {
		_ = os.Remove(tmpPath)
		return "", copyErr
	}
	if closeErr != nil {
		_ = os.Remove(tmpPath)
		return "", closeErr
	}

	if err := os.Rename(tmpPath, fullDest); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	return "/metadata/" + destName, nil
}

func (s *Server) applyTMDBResult(ctx context.Context, item *VideoItem, res MetadataSearchResult) error {
	item.TMDBID = res.ID
	if res.Title != "" {
		item.Title = res.Title
	}
	item.Year = res.Year
	item.Overview = res.Overview
	item.Rating = res.Rating
	item.MetaChecked = true

	if res.PosterPath != "" {
		posterName := strconv.Itoa(res.ID) + "_poster" + safeImageExt(res.PosterPath)
		localPoster, err := s.tmdb.downloadImage(ctx, "w500", res.PosterPath, s.metadataDir, posterName)
		if err != nil {
			log.Printf("aviso: erro ao baixar pôster do TMDB %d: %v", res.ID, err)
		} else if localPoster != "" {
			item.Cover = localPoster
		}
	}

	if res.BackdropPath != "" {
		backdropName := strconv.Itoa(res.ID) + "_backdrop" + safeImageExt(res.BackdropPath)
		localBackdrop, err := s.tmdb.downloadImage(ctx, "w1280", res.BackdropPath, s.metadataDir, backdropName)
		if err != nil {
			log.Printf("aviso: erro ao baixar backdrop do TMDB %d: %v", res.ID, err)
		} else if localBackdrop != "" {
			item.Backdrop = localBackdrop
		}
	}

	return nil
}

func (s *Server) handleMetadataFile(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "Método não permitido", http.StatusMethodNotAllowed)
		return
	}

	if _, _, ok := s.getSessionUser(r); !ok {
		http.Error(w, http.StatusText(http.StatusUnauthorized), http.StatusUnauthorized)
		return
	}

	name := strings.TrimPrefix(r.URL.Path, "/metadata/")
	if name == "" || strings.ContainsAny(name, `/\`) || strings.ContainsRune(name, 0) || name == "." || name == ".." {
		http.Error(w, "Acesso negado", http.StatusForbidden)
		return
	}

	fullPath := filepath.Join(s.metadataDir, name)
	absTarget, err := filepath.Abs(fullPath)
	if err != nil {
		http.Error(w, "Acesso negado", http.StatusForbidden)
		return
	}

	prefix := s.metadataDir
	if !strings.HasSuffix(prefix, string(filepath.Separator)) {
		prefix += string(filepath.Separator)
	}
	if !strings.HasPrefix(absTarget, prefix) {
		http.Error(w, "Acesso negado", http.StatusForbidden)
		return
	}

	info, err := os.Stat(absTarget)
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}

	w.Header().Set("Cache-Control", "public, max-age=604800")
	http.ServeFile(w, r, absTarget)
}

func (s *Server) handleMetadataEnrich(w http.ResponseWriter, r *http.Request) {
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
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Apenas administradores podem buscar dados no TMDB"})
		return
	}

	if s.tmdb == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Configure tmdb_token no config.json para buscar dados no TMDB."})
		return
	}

	force := r.URL.Query().Get("force") == "true"

	s.metaMu.Lock()
	defer s.metaMu.Unlock()

	type targetRef struct {
		collection string
		idx        int
		title      string
	}

	s.cfgMu.RLock()
	colOrder := append([]string(nil), s.collectionOrder...)
	s.cfgMu.RUnlock()

	s.catalogMu.RLock()
	targets := make([]targetRef, 0)
	for _, colName := range colOrder {
		items := s.catalog.Collections[colName]
		for i, item := range items {
			if item.TMDBID == 0 && (force || !item.MetaChecked) {
				targets = append(targets, targetRef{
					collection: colName,
					idx:        i,
					title:      item.Title,
				})
			}
		}
	}
	s.catalogMu.RUnlock()

	checked := 0
	matched := 0
	errCount := 0

	for _, t := range targets {
		checked++
		query, year := cleanTitleForSearch(t.title)
		results, err := s.tmdb.searchMovie(r.Context(), query, year)
		if err != nil {
			log.Printf("erro TMDB para %q (%q, %s): %v", t.title, query, year, err)
			errCount++
			if errors.Is(err, context.Canceled) {
				break
			}
			continue
		}
		if len(results) == 0 && year != "" {
			results, err = s.tmdb.searchMovie(r.Context(), query, "")
			if err != nil {
				log.Printf("erro TMDB (sem ano) para %q: %v", t.title, err)
				errCount++
				continue
			}
		}

		s.catalogMu.Lock()
		items := s.catalog.Collections[t.collection]
		if t.idx < len(items) {
			if len(results) > 0 {
				_ = s.applyTMDBResult(r.Context(), &items[t.idx], results[0])
				matched++
			} else {
				items[t.idx].MetaChecked = true
			}
			s.catalog.UpdatedAt = time.Now().UTC()
		}
		s.catalogMu.Unlock()

		if checked%10 == 0 {
			s.catalogMu.RLock()
			snapshot := s.catalog
			s.catalogMu.RUnlock()
			_ = s.saveCatalogCache(snapshot)
		}

		time.Sleep(150 * time.Millisecond)
	}

	s.catalogMu.Lock()
	s.catalog.UpdatedAt = time.Now().UTC()
	finalCache := s.catalog
	s.catalogMu.Unlock()

	if err := s.saveCatalogCache(finalCache); err != nil {
		log.Printf("aviso: erro ao salvar cache após enriquecimento: %v", err)
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":         true,
		"checked":    checked,
		"matched":    matched,
		"errors":     errCount,
		"updated_at": finalCache.UpdatedAt.Format(time.RFC3339),
	})
}

func (s *Server) handleMetadataSearch(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	user, _, ok := s.getSessionUser(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Não autenticado"})
		return
	}
	if !isAdmin(user) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Apenas administradores podem buscar dados no TMDB"})
		return
	}

	if s.tmdb == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Configure tmdb_token no config.json para buscar dados no TMDB."})
		return
	}

	rawQuery := strings.TrimSpace(r.URL.Query().Get("q"))
	if rawQuery == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Informe o termo de busca (q)."})
		return
	}

	year := strings.TrimSpace(r.URL.Query().Get("year"))
	query := rawQuery
	if year == "" && r.URL.Query().Get("clean") == "true" {
		query, year = cleanTitleForSearch(rawQuery)
	}

	results, err := s.tmdb.searchMovie(r.Context(), query, year)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]string{"error": err.Error()})
		return
	}
	if len(results) == 0 && year != "" && r.URL.Query().Get("clean") == "true" {
		results, err = s.tmdb.searchMovie(r.Context(), query, "")
		if err != nil {
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": err.Error()})
			return
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"query":   query,
		"year":    year,
		"results": results,
	})
}

func (s *Server) handleMetadataSelect(w http.ResponseWriter, r *http.Request) {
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
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Apenas administradores podem alterar metadados do TMDB"})
		return
	}

	if s.tmdb == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Configure tmdb_token no config.json para buscar dados no TMDB."})
		return
	}

	var req SelectMetadataRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}

	if !userHasCollection(user, req.Collection) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Sem permissão nesta coleção"})
		return
	}

	res := MetadataSearchResult{
		ID:           req.TMDBID,
		Title:        req.Title,
		Year:         req.Year,
		Overview:     req.Overview,
		Rating:       req.Rating,
		PosterPath:   req.PosterPath,
		BackdropPath: req.BackdropPath,
	}

	s.catalogMu.Lock()
	items := s.catalog.Collections[req.Collection]
	foundIdx := -1
	for i := range items {
		if items[i].Path == req.Path {
			foundIdx = i
			break
		}
	}
	if foundIdx < 0 {
		s.catalogMu.Unlock()
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "Vídeo não encontrado no catálogo"})
		return
	}
	updated := items[foundIdx]
	s.catalogMu.Unlock()

	if err := s.applyTMDBResult(r.Context(), &updated, res); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	s.catalogMu.Lock()
	if foundIdx < len(s.catalog.Collections[req.Collection]) && s.catalog.Collections[req.Collection][foundIdx].Path == req.Path {
		s.catalog.Collections[req.Collection][foundIdx] = updated
	}
	s.catalog.UpdatedAt = time.Now().UTC()
	snapshot := s.catalog
	s.catalogMu.Unlock()

	if err := s.saveCatalogCache(snapshot); err != nil {
		log.Printf("aviso: erro ao salvar cache após seleção manual: %v", err)
	}

	writeJSON(w, http.StatusOK, updated)
}
