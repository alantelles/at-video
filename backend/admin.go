package main

import (
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

type PublicUser struct {
	Username       string   `json:"username"`
	Role           string   `json:"role"`
	Theme          string   `json:"theme"`
	ShowInProfiles bool     `json:"show_in_profiles"`
	Collections    []string `json:"collections"`
}

type AdminUsersResponse struct {
	CurrentUsername string       `json:"current_username"`
	Collections     []string     `json:"collections"`
	Users           []PublicUser `json:"users"`
}

type AdminUserPayload struct {
	Username       string   `json:"username"`
	Password       string   `json:"password"`
	Role           string   `json:"role"`
	Theme          *string  `json:"theme,omitempty"`
	ShowInProfiles *bool    `json:"show_in_profiles,omitempty"`
	Collections    []string `json:"collections"`
}

func (s *Server) requireAdmin(w http.ResponseWriter, r *http.Request) (User, bool) {
	user, _, ok := s.getSessionUser(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Não autenticado"})
		return User{}, false
	}
	if !isAdmin(user) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Acesso restrito a administradores"})
		return User{}, false
	}
	return user, true
}

func (s *Server) saveConfigLocked() error {
	if s.configPath == "" {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(s.configPath), 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(s.cfg, "", "  ")
	if err != nil {
		return err
	}
	data = append(data, '\n')
	tmpPath := s.configPath + ".tmp"
	mode := os.FileMode(0o600)
	var origUID, origGID int
	hasOrigStat := false
	if info, err := os.Stat(s.configPath); err == nil {
		mode = info.Mode().Perm()
		if st, ok := info.Sys().(*syscall.Stat_t); ok {
			origUID = int(st.Uid)
			origGID = int(st.Gid)
			hasOrigStat = true
		}
	}
	if err := os.WriteFile(tmpPath, data, mode); err != nil {
		return err
	}
	if hasOrigStat {
		_ = os.Chown(tmpPath, origUID, origGID)
	}
	_ = os.Chmod(tmpPath, mode)
	if err := os.Rename(tmpPath, s.configPath); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	return nil
}

func (s *Server) filterValidCollectionsLocked(cols []string) []string {
	seen := make(map[string]bool, len(cols))
	out := make([]string, 0, len(cols))
	for _, c := range cols {
		name := strings.TrimSpace(c)
		if name == "" || seen[name] {
			continue
		}
		if _, exists := s.collections[name]; !exists {
			continue
		}
		seen[name] = true
		out = append(out, name)
	}
	return out
}

func (s *Server) syncSessionsForUser(oldUsername string, updated *User) {
	s.sessionsMu.Lock()
	defer s.sessionsMu.Unlock()
	changed := false
	for token, entry := range s.sessions {
		if entry.User.Username != oldUsername {
			continue
		}
		if updated == nil {
			delete(s.sessions, token)
			changed = true
			continue
		}
		copyUser := *updated
		copyUser.Role = normalizeRole(copyUser.Role)
		if isAdmin(copyUser) {
			copyUser.ShowInProfiles = false
		}
		copyUser.Collections = append([]string(nil), updated.Collections...)
		entry.User = copyUser
		s.sessions[token] = entry
		changed = true
	}
	if changed {
		s.saveSessionsLocked()
	}
}

func countAdmins(users []User) int {
	n := 0
	for _, u := range users {
		if isAdmin(u) {
			n++
		}
	}
	return n
}

func toPublicUser(u User) PublicUser {
	cols := append([]string(nil), u.Collections...)
	if cols == nil {
		cols = []string{}
	}
	role := normalizeRole(u.Role)
	showInProfiles := u.ShowInProfiles && role != "admin"
	return PublicUser{
		Username:       u.Username,
		Role:           role,
		Theme:          normalizeTheme(u.Theme),
		ShowInProfiles: showInProfiles,
		Collections:    cols,
	}
}

func (s *Server) handleAdminUsers(w http.ResponseWriter, r *http.Request) {
	currentUser, ok := s.requireAdmin(w, r)
	if !ok {
		return
	}

	switch r.Method {
	case http.MethodGet:
		s.cfgMu.RLock()
		users := make([]PublicUser, 0, len(s.cfg.Users))
		for _, u := range s.cfg.Users {
			users = append(users, toPublicUser(u))
		}
		s.cfgMu.RUnlock()

		cols := append([]string(nil), s.collectionOrder...)
		if cols == nil {
			cols = []string{}
		}
		writeJSON(w, http.StatusOK, AdminUsersResponse{
			CurrentUsername: currentUser.Username,
			Collections:     cols,
			Users:           users,
		})

	case http.MethodPost:
		var req AdminUserPayload
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
			return
		}

		username := strings.TrimSpace(req.Username)
		if username == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Nome de usuário obrigatório"})
			return
		}
		if req.Password == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Senha obrigatória"})
			return
		}
		role := normalizeRole(req.Role)
		theme := "dark"
		if req.Theme != nil {
			theme = normalizeTheme(*req.Theme)
		}
		showInProfiles := false
		if req.ShowInProfiles != nil && role != "admin" {
			showInProfiles = *req.ShowInProfiles
		}

		s.cfgMu.Lock()
		cols := s.filterValidCollectionsLocked(req.Collections)
		newUser := User{
			Username:       username,
			Password:       req.Password,
			Role:           role,
			Theme:          theme,
			ShowInProfiles: showInProfiles,
			Collections:    cols,
		}
		for _, u := range s.cfg.Users {
			if u.Username == username {
				s.cfgMu.Unlock()
				writeJSON(w, http.StatusConflict, map[string]string{"error": "Já existe um usuário com esse nome"})
				return
			}
		}
		s.cfg.Users = append(s.cfg.Users, newUser)
		if err := s.saveConfigLocked(); err != nil {
			s.cfg.Users = s.cfg.Users[:len(s.cfg.Users)-1]
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao salvar configuração: " + err.Error()})
			return
		}
		s.cfgMu.Unlock()

		writeJSON(w, http.StatusCreated, toPublicUser(newUser))

	default:
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
	}
}

func (s *Server) handleAdminUserByName(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.requireAdmin(w, r); !ok {
		return
	}

	rawName := strings.TrimPrefix(r.URL.Path, "/api/admin/users/")
	if rawName == "" || strings.Contains(rawName, "/") {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Usuário inválido"})
		return
	}
	targetName, err := url.PathUnescape(rawName)
	if err != nil || strings.TrimSpace(targetName) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Usuário inválido"})
		return
	}

	switch r.Method {
	case http.MethodPut:
		var req AdminUserPayload
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
			return
		}

		newUsername := strings.TrimSpace(req.Username)
		if newUsername == "" {
			newUsername = targetName
		}

		s.cfgMu.Lock()
		idx := -1
		for i := range s.cfg.Users {
			if s.cfg.Users[i].Username == targetName {
				idx = i
				break
			}
		}
		if idx < 0 {
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "Usuário não encontrado"})
			return
		}

		if newUsername != targetName {
			for i := range s.cfg.Users {
				if i != idx && s.cfg.Users[i].Username == newUsername {
					s.cfgMu.Unlock()
					writeJSON(w, http.StatusConflict, map[string]string{"error": "Já existe um usuário com esse nome"})
					return
				}
			}
		}

		prev := s.cfg.Users[idx]
		updated := prev
		updated.Username = newUsername
		if req.Password != "" {
			updated.Password = req.Password
		}
		if strings.TrimSpace(req.Role) != "" {
			updated.Role = normalizeRole(req.Role)
		} else {
			updated.Role = normalizeRole(updated.Role)
		}
		if req.ShowInProfiles != nil {
			updated.ShowInProfiles = *req.ShowInProfiles
		}
		if req.Theme != nil {
			updated.Theme = normalizeTheme(*req.Theme)
		}
		if isAdmin(updated) {
			updated.ShowInProfiles = false
		}
		if req.Collections != nil {
			updated.Collections = s.filterValidCollectionsLocked(req.Collections)
		}

		if isAdmin(prev) && !isAdmin(updated) && countAdmins(s.cfg.Users) <= 1 {
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Não é possível remover o papel de admin do único administrador"})
			return
		}

		s.cfg.Users[idx] = updated
		if err := s.saveConfigLocked(); err != nil {
			s.cfg.Users[idx] = prev
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao salvar configuração: " + err.Error()})
			return
		}
		s.cfgMu.Unlock()

		s.syncSessionsForUser(targetName, &updated)
		if newUsername != targetName {
			s.renameUserState(targetName, newUsername)
		}
		writeJSON(w, http.StatusOK, toPublicUser(updated))

	case http.MethodDelete:
		s.cfgMu.Lock()
		idx := -1
		for i := range s.cfg.Users {
			if s.cfg.Users[i].Username == targetName {
				idx = i
				break
			}
		}
		if idx < 0 {
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "Usuário não encontrado"})
			return
		}

		prev := s.cfg.Users[idx]
		if isAdmin(prev) && countAdmins(s.cfg.Users) <= 1 {
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Não é possível remover o único administrador"})
			return
		}

		prevSlice := append([]User(nil), s.cfg.Users...)
		s.cfg.Users = append(s.cfg.Users[:idx], s.cfg.Users[idx+1:]...)
		if err := s.saveConfigLocked(); err != nil {
			s.cfg.Users = prevSlice
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao salvar configuração: " + err.Error()})
			return
		}
		s.cfgMu.Unlock()

		s.syncSessionsForUser(targetName, nil)
		s.deleteUserState(targetName)
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})

	default:
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
	}
}

type AdminCollectionView struct {
	Name   string `json:"name"`
	Path   string `json:"path"`
	Exists bool   `json:"exists"`
	Items  int    `json:"items"`
}

type AdminCollectionsResponse struct {
	Collections []AdminCollectionView `json:"collections"`
}

type AdminCollectionPayload struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

func validateCollectionName(name string) bool {
	if name == "" || name == "." || name == ".." {
		return false
	}
	return !strings.ContainsAny(name, `/\`)
}

func (s *Server) configBaseDir() string {
	if s.configPath != "" {
		return filepath.Dir(s.configPath)
	}
	return filepath.Dir(s.cachePath)
}

func (s *Server) dirExists(p string) bool {
	info, err := os.Stat(p)
	return err == nil && info.IsDir()
}

func (s *Server) buildAdminCollectionView(name, rawPath, absPath string, count int) AdminCollectionView {
	return AdminCollectionView{
		Name:   name,
		Path:   rawPath,
		Exists: s.dirExists(absPath),
		Items:  count,
	}
}

func (s *Server) handleAdminCollections(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.requireAdmin(w, r); !ok {
		return
	}

	switch r.Method {
	case http.MethodGet:
		s.cfgMu.RLock()
		cfgCols := append([]CollectionConfig(nil), s.cfg.Collections...)
		absMap := make(map[string]string, len(s.collections))
		for k, v := range s.collections {
			absMap[k] = v
		}
		s.cfgMu.RUnlock()

		s.catalogMu.RLock()
		counts := make(map[string]int, len(s.catalog.Collections))
		for k, v := range s.catalog.Collections {
			counts[k] = len(v)
		}
		s.catalogMu.RUnlock()

		out := make([]AdminCollectionView, 0, len(cfgCols))
		for _, c := range cfgCols {
			name := strings.TrimSpace(c.Name)
			if name == "" {
				continue
			}
			absPath := absMap[name]
			if absPath == "" {
				absPath, _ = resolvePath(s.configBaseDir(), c.Path)
			}
			out = append(out, s.buildAdminCollectionView(name, c.Path, absPath, counts[name]))
		}
		writeJSON(w, http.StatusOK, AdminCollectionsResponse{Collections: out})

	case http.MethodPost:
		var req AdminCollectionPayload
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
			return
		}

		name := strings.TrimSpace(req.Name)
		rawPath := strings.TrimSpace(req.Path)
		if !validateCollectionName(name) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Nome de coleção inválido (não use barras ou '.'/'..')"})
			return
		}
		if rawPath == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Caminho da pasta obrigatório"})
			return
		}

		absPath, err := resolvePath(s.configBaseDir(), rawPath)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Caminho inválido: " + err.Error()})
			return
		}

		s.cfgMu.Lock()
		if _, exists := s.collections[name]; exists {
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusConflict, map[string]string{"error": "Já existe uma coleção com esse nome"})
			return
		}

		prevCfgCols := append([]CollectionConfig(nil), s.cfg.Collections...)
		prevOrder := append([]string(nil), s.collectionOrder...)
		s.cfg.Collections = append(s.cfg.Collections, CollectionConfig{Name: name, Path: rawPath})
		s.collections[name] = absPath
		s.collectionOrder = append(s.collectionOrder, name)

		if err := s.saveConfigLocked(); err != nil {
			s.cfg.Collections = prevCfgCols
			s.collectionOrder = prevOrder
			delete(s.collections, name)
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao salvar configuração: " + err.Error()})
			return
		}
		s.cfgMu.Unlock()

		items, err := scanCollectionDir(name, absPath)
		if err != nil {
			items = []VideoItem{}
		}
		s.catalogMu.Lock()
		if s.catalog.Collections == nil {
			s.catalog.Collections = make(map[string][]VideoItem)
		}
		s.catalog.Collections[name] = items
		s.catalog.UpdatedAt = time.Now().UTC()
		snapshot := s.catalog
		s.catalogMu.Unlock()
		_ = s.saveCatalogCache(snapshot)

		writeJSON(w, http.StatusCreated, s.buildAdminCollectionView(name, rawPath, absPath, len(items)))

	default:
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
	}
}

func (s *Server) handleAdminCollectionByName(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.requireAdmin(w, r); !ok {
		return
	}

	rawName := strings.TrimPrefix(r.URL.Path, "/api/admin/collections/")
	if rawName == "" || strings.Contains(rawName, "/") {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Coleção inválida"})
		return
	}
	targetName, err := url.PathUnescape(rawName)
	if err != nil || !validateCollectionName(targetName) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Coleção inválida"})
		return
	}

	switch r.Method {
	case http.MethodPut:
		var req AdminCollectionPayload
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
			return
		}

		newName := strings.TrimSpace(req.Name)
		if newName == "" {
			newName = targetName
		}
		if !validateCollectionName(newName) {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Nome de coleção inválido"})
			return
		}
		newRawPath := strings.TrimSpace(req.Path)
		if newRawPath == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Caminho da pasta obrigatório"})
			return
		}
		absPath, err := resolvePath(s.configBaseDir(), newRawPath)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Caminho inválido: " + err.Error()})
			return
		}

		var updatedUsers []User

		s.cfgMu.Lock()
		idx := -1
		for i := range s.cfg.Collections {
			if s.cfg.Collections[i].Name == targetName {
				idx = i
				break
			}
		}
		if idx < 0 {
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "Coleção não encontrada"})
			return
		}
		if newName != targetName {
			if _, exists := s.collections[newName]; exists {
				s.cfgMu.Unlock()
				writeJSON(w, http.StatusConflict, map[string]string{"error": "Já existe uma coleção com esse nome"})
				return
			}
		}

		prevCfgCols := append([]CollectionConfig(nil), s.cfg.Collections...)
		prevUsers := make([]User, len(s.cfg.Users))
		for i := range s.cfg.Users {
			prevUsers[i] = s.cfg.Users[i]
			prevUsers[i].Collections = append([]string(nil), s.cfg.Users[i].Collections...)
		}
		prevOrder := append([]string(nil), s.collectionOrder...)
		prevAbsPath := s.collections[targetName]

		s.cfg.Collections[idx] = CollectionConfig{Name: newName, Path: newRawPath}
		if newName != targetName {
			delete(s.collections, targetName)
			for i := range s.collectionOrder {
				if s.collectionOrder[i] == targetName {
					s.collectionOrder[i] = newName
				}
			}
			for i := range s.cfg.Users {
				for j := range s.cfg.Users[i].Collections {
					if s.cfg.Users[i].Collections[j] == targetName {
						s.cfg.Users[i].Collections[j] = newName
					}
				}
				uCopy := s.cfg.Users[i]
				uCopy.Collections = append([]string(nil), s.cfg.Users[i].Collections...)
				updatedUsers = append(updatedUsers, uCopy)
			}
		}
		s.collections[newName] = absPath

		if err := s.saveConfigLocked(); err != nil {
			s.cfg.Collections = prevCfgCols
			s.cfg.Users = prevUsers
			s.collectionOrder = prevOrder
			delete(s.collections, newName)
			s.collections[targetName] = prevAbsPath
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao salvar configuração: " + err.Error()})
			return
		}
		s.cfgMu.Unlock()

		for i := range updatedUsers {
			u := updatedUsers[i]
			s.syncSessionsForUser(u.Username, &u)
		}

		items, err := scanCollectionDir(newName, absPath)
		if err != nil {
			items = []VideoItem{}
		}
		s.catalogMu.Lock()
		if s.catalog.Collections == nil {
			s.catalog.Collections = make(map[string][]VideoItem)
		}
		if newName != targetName {
			delete(s.catalog.Collections, targetName)
		}
		s.catalog.Collections[newName] = items
		s.catalog.UpdatedAt = time.Now().UTC()
		snapshot := s.catalog
		s.catalogMu.Unlock()
		_ = s.saveCatalogCache(snapshot)

		writeJSON(w, http.StatusOK, s.buildAdminCollectionView(newName, newRawPath, absPath, len(items)))

	case http.MethodDelete:
		s.cfgMu.Lock()
		idx := -1
		for i := range s.cfg.Collections {
			if s.cfg.Collections[i].Name == targetName {
				idx = i
				break
			}
		}
		if idx < 0 {
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusNotFound, map[string]string{"error": "Coleção não encontrada"})
			return
		}

		prevCfgCols := append([]CollectionConfig(nil), s.cfg.Collections...)
		prevUsers := make([]User, len(s.cfg.Users))
		for i := range s.cfg.Users {
			prevUsers[i] = s.cfg.Users[i]
			prevUsers[i].Collections = append([]string(nil), s.cfg.Users[i].Collections...)
		}
		prevOrder := append([]string(nil), s.collectionOrder...)
		prevAbsPath := s.collections[targetName]

		s.cfg.Collections = append(s.cfg.Collections[:idx], s.cfg.Collections[idx+1:]...)
		delete(s.collections, targetName)
		newOrder := make([]string, 0, len(s.collectionOrder))
		for _, c := range s.collectionOrder {
			if c != targetName {
				newOrder = append(newOrder, c)
			}
		}
		s.collectionOrder = newOrder

		updatedUsers := make([]User, 0, len(s.cfg.Users))
		for i := range s.cfg.Users {
			filtered := make([]string, 0, len(s.cfg.Users[i].Collections))
			for _, c := range s.cfg.Users[i].Collections {
				if c != targetName {
					filtered = append(filtered, c)
				}
			}
			s.cfg.Users[i].Collections = filtered
			uCopy := s.cfg.Users[i]
			uCopy.Collections = append([]string(nil), filtered...)
			updatedUsers = append(updatedUsers, uCopy)
		}

		if err := s.saveConfigLocked(); err != nil {
			s.cfg.Collections = prevCfgCols
			s.cfg.Users = prevUsers
			s.collectionOrder = prevOrder
			s.collections[targetName] = prevAbsPath
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao salvar configuração: " + err.Error()})
			return
		}
		s.cfgMu.Unlock()

		for i := range updatedUsers {
			u := updatedUsers[i]
			s.syncSessionsForUser(u.Username, &u)
		}

		s.catalogMu.Lock()
		delete(s.catalog.Collections, targetName)
		s.catalog.UpdatedAt = time.Now().UTC()
		snapshot := s.catalog
		s.catalogMu.Unlock()
		_ = s.saveCatalogCache(snapshot)

		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})

	default:
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
	}
}

type AdminSettingsPayload struct {
	DisableVideoTranscode bool `json:"disable_video_transcode"`
}

func (s *Server) isVideoTranscodeDisabled() bool {
	s.cfgMu.RLock()
	defer s.cfgMu.RUnlock()
	return s.cfg.DisableVideoTranscode
}

func (s *Server) handleAdminSettings(w http.ResponseWriter, r *http.Request) {
	if _, ok := s.requireAdmin(w, r); !ok {
		return
	}

	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, AdminSettingsPayload{
			DisableVideoTranscode: s.isVideoTranscodeDisabled(),
		})

	case http.MethodPut:
		var req AdminSettingsPayload
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
			return
		}

		s.cfgMu.Lock()
		prev := s.cfg.DisableVideoTranscode
		s.cfg.DisableVideoTranscode = req.DisableVideoTranscode
		if err := s.saveConfigLocked(); err != nil {
			s.cfg.DisableVideoTranscode = prev
			s.cfgMu.Unlock()
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao salvar configuração: " + err.Error()})
			return
		}
		s.cfgMu.Unlock()

		writeJSON(w, http.StatusOK, AdminSettingsPayload{
			DisableVideoTranscode: req.DisableVideoTranscode,
		})

	default:
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
	}
}
