package main

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const (
	profileSessionsCookieName = "profile_sessions"
	sessionTTL                = 24 * time.Hour
)

type SessionEntry struct {
	User      User      `json:"user"`
	ExpiresAt time.Time `json:"expires_at"`
}

type PublicProfile struct {
	Username   string `json:"username"`
	Theme      string `json:"theme,omitempty"`
	HasSession bool   `json:"has_session"`
}

type ProfilesResponse struct {
	Profiles []PublicProfile `json:"profiles"`
}

type SelectProfileRequest struct {
	Username string `json:"username"`
}

func (s *Server) loadSessions() {
	if s.sessionsPath == "" {
		return
	}
	data, err := os.ReadFile(s.sessionsPath)
	if err != nil {
		if !errors.Is(err, os.ErrNotExist) {
			log.Printf("aviso: falha ao ler sessões em %s: %v", s.sessionsPath, err)
		}
		return
	}

	var loaded map[string]SessionEntry
	if err := json.Unmarshal(data, &loaded); err != nil {
		log.Printf("aviso: arquivo de sessões inválido em %s: %v", s.sessionsPath, err)
		return
	}

	now := time.Now().UTC()
	valid := make(map[string]SessionEntry, len(loaded))
	for token, entry := range loaded {
		if token == "" || !entry.ExpiresAt.After(now) {
			continue
		}
		entry.User.Role = normalizeRole(entry.User.Role)
		if isAdmin(entry.User) {
			entry.User.ShowInProfiles = false
		}
		valid[token] = entry
	}

	s.sessionsMu.Lock()
	s.sessions = valid
	s.sessionsMu.Unlock()
}

func (s *Server) saveSessionsLocked() {
	if s.sessionsPath == "" {
		return
	}
	if err := os.MkdirAll(filepath.Dir(s.sessionsPath), 0o755); err != nil {
		log.Printf("aviso: falha ao criar diretório de sessões: %v", err)
		return
	}

	now := time.Now().UTC()
	active := make(map[string]SessionEntry, len(s.sessions))
	for token, entry := range s.sessions {
		if token == "" || !entry.ExpiresAt.After(now) {
			delete(s.sessions, token)
			continue
		}
		active[token] = entry
	}

	data, err := json.Marshal(active)
	if err != nil {
		log.Printf("aviso: falha ao serializar sessões: %v", err)
		return
	}

	tmpPath := s.sessionsPath + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0o600); err != nil {
		log.Printf("aviso: falha ao gravar sessões em %s: %v", tmpPath, err)
		return
	}
	if err := os.Rename(tmpPath, s.sessionsPath); err != nil {
		_ = os.Remove(tmpPath)
		log.Printf("aviso: falha ao persistir sessões em %s: %v", s.sessionsPath, err)
	}
}

func (s *Server) setSessionCookie(w http.ResponseWriter, r *http.Request, token string, expiresAt time.Time) {
	maxAge := int(time.Until(expiresAt).Seconds())
	if maxAge < 1 {
		maxAge = 1
	}
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		Secure:   s.isHTTPS(r),
		MaxAge:   maxAge,
		Expires:  expiresAt,
	})
}

func (s *Server) clearSessionCookie(w http.ResponseWriter, r *http.Request) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookieName,
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		Secure:   s.isHTTPS(r),
		MaxAge:   -1,
		Expires:  time.Unix(0, 0),
	})
}

func readProfileTokens(r *http.Request) []string {
	cookie, err := r.Cookie(profileSessionsCookieName)
	if err != nil || strings.TrimSpace(cookie.Value) == "" {
		return nil
	}
	parts := strings.Split(cookie.Value, ",")
	seen := make(map[string]bool, len(parts))
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		tok := strings.TrimSpace(p)
		if tok == "" || seen[tok] {
			continue
		}
		seen[tok] = true
		out = append(out, tok)
	}
	return out
}

func (s *Server) writeProfileTokens(w http.ResponseWriter, r *http.Request, tokens []string) {
	now := time.Now().UTC()
	seenUser := make(map[string]bool, len(tokens))
	valid := make([]string, 0, len(tokens))
	var maxExpiry time.Time

	s.sessionsMu.RLock()
	// Percorre de trás para frente para priorizar o token mais recente de cada usuário
	for i := len(tokens) - 1; i >= 0; i-- {
		tok := tokens[i]
		entry, ok := s.sessions[tok]
		if !ok || !entry.ExpiresAt.After(now) || isAdmin(entry.User) {
			continue
		}
		if seenUser[entry.User.Username] {
			continue
		}
		seenUser[entry.User.Username] = true
		valid = append(valid, tok)
		if entry.ExpiresAt.After(maxExpiry) {
			maxExpiry = entry.ExpiresAt
		}
	}
	s.sessionsMu.RUnlock()

	if len(valid) == 0 {
		http.SetCookie(w, &http.Cookie{
			Name:     profileSessionsCookieName,
			Value:    "",
			Path:     "/",
			HttpOnly: true,
			SameSite: http.SameSiteLaxMode,
			Secure:   s.isHTTPS(r),
			MaxAge:   -1,
			Expires:  time.Unix(0, 0),
		})
		return
	}

	// Mantém ordem cronológica
	for i, j := 0, len(valid)-1; i < j; i, j = i+1, j-1 {
		valid[i], valid[j] = valid[j], valid[i]
	}

	maxAge := int(time.Until(maxExpiry).Seconds())
	if maxAge < 1 {
		maxAge = 1
	}
	http.SetCookie(w, &http.Cookie{
		Name:     profileSessionsCookieName,
		Value:    strings.Join(valid, ","),
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		Secure:   s.isHTTPS(r),
		MaxAge:   maxAge,
		Expires:  maxExpiry,
	})
}

func (s *Server) findDeviceProfileSession(r *http.Request, username string) (string, SessionEntry, bool) {
	now := time.Now().UTC()
	candidates := readProfileTokens(r)
	if activeCookie, err := r.Cookie(sessionCookieName); err == nil && activeCookie.Value != "" {
		candidates = append(candidates, activeCookie.Value)
	}

	s.sessionsMu.RLock()
	defer s.sessionsMu.RUnlock()
	for i := len(candidates) - 1; i >= 0; i-- {
		tok := candidates[i]
		entry, ok := s.sessions[tok]
		if !ok || !entry.ExpiresAt.After(now) {
			continue
		}
		if isAdmin(entry.User) {
			continue
		}
		if entry.User.Username == username {
			return tok, entry, true
		}
	}
	return "", SessionEntry{}, false
}

func (s *Server) isSelectableProfile(username string) bool {
	s.cfgMu.RLock()
	defer s.cfgMu.RUnlock()
	for i := range s.cfg.Users {
		u := &s.cfg.Users[i]
		if u.Username == username {
			return !isAdmin(*u) && u.ShowInProfiles
		}
	}
	return false
}

func (s *Server) handleProfiles(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	s.cfgMu.RLock()
	type profileEntry struct {
		name  string
		theme string
	}
	entries := make([]profileEntry, 0, len(s.cfg.Users))
	for i := range s.cfg.Users {
		u := &s.cfg.Users[i]
		if isAdmin(*u) || !u.ShowInProfiles {
			continue
		}
		entries = append(entries, profileEntry{
			name:  u.Username,
			theme: normalizeTheme(u.Theme),
		})
	}
	s.cfgMu.RUnlock()

	profiles := make([]PublicProfile, 0, len(entries))
	for _, entry := range entries {
		_, _, hasSession := s.findDeviceProfileSession(r, entry.name)
		profiles = append(profiles, PublicProfile{
			Username:   entry.name,
			Theme:      entry.theme,
			HasSession: hasSession,
		})
	}

	writeJSON(w, http.StatusOK, ProfilesResponse{Profiles: profiles})
}

func (s *Server) handleProfileSelect(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	var req SelectProfileRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}

	username := strings.TrimSpace(req.Username)
	if username == "" || !s.isSelectableProfile(username) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Perfil não disponível para seleção direta"})
		return
	}

	token, entry, ok := s.findDeviceProfileSession(r, username)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Sessão não encontrada neste dispositivo. Informe a senha."})
		return
	}

	s.setSessionCookie(w, r, token, entry.ExpiresAt)
	writeJSON(w, http.StatusOK, map[string]string{
		"username": entry.User.Username,
		"role":     normalizeRole(entry.User.Role),
		"theme":    normalizeTheme(entry.User.Theme),
	})
}
