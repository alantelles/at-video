package main

import (
	"encoding/json"
	"errors"
	"log"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const resumeEndThresholdSeconds = 180.0 // 3 minutos

type UserMediaState struct {
	Position  float64   `json:"position,omitempty"`
	Duration  float64   `json:"duration,omitempty"`
	Watched   bool      `json:"watched,omitempty"`
	Liked     bool      `json:"liked,omitempty"`
	UpdatedAt time.Time `json:"updated_at,omitempty"`
}

type UserStatesResponse struct {
	States map[string]UserMediaState `json:"states"`
}

type UserStateUpdateRequest struct {
	Path     string   `json:"path"`
	Position *float64 `json:"position,omitempty"`
	Duration *float64 `json:"duration,omitempty"`
	Liked    *bool    `json:"liked,omitempty"`
	Watched  *bool    `json:"watched,omitempty"`
}

func (s *Server) loadUserState() {
	if s.userStatePath == "" {
		return
	}
	data, err := os.ReadFile(s.userStatePath)
	if err != nil {
		if !errors.Is(err, os.ErrNotExist) {
			log.Printf("aviso: falha ao ler estado de usuários em %s: %v", s.userStatePath, err)
		}
		return
	}

	var loaded map[string]map[string]UserMediaState
	if err := json.Unmarshal(data, &loaded); err != nil {
		log.Printf("aviso: arquivo de estado de usuários inválido em %s: %v", s.userStatePath, err)
		return
	}
	if loaded == nil {
		loaded = make(map[string]map[string]UserMediaState)
	}

	s.userStateMu.Lock()
	s.userState = loaded
	s.userStateMu.Unlock()
}

func (s *Server) saveUserStateLocked() {
	if s.userStatePath == "" {
		return
	}
	if err := os.MkdirAll(filepath.Dir(s.userStatePath), 0o755); err != nil {
		log.Printf("aviso: falha ao criar diretório de estado de usuários: %v", err)
		return
	}

	data, err := json.MarshalIndent(s.userState, "", "  ")
	if err != nil {
		log.Printf("aviso: falha ao serializar estado de usuários: %v", err)
		return
	}

	tmpPath := s.userStatePath + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0o600); err != nil {
		log.Printf("aviso: falha ao gravar estado de usuários em %s: %v", tmpPath, err)
		return
	}
	if err := os.Rename(tmpPath, s.userStatePath); err != nil {
		_ = os.Remove(tmpPath)
		log.Printf("aviso: falha ao persistir estado de usuários em %s: %v", s.userStatePath, err)
	}
}

func (s *Server) getUserStatesCopy(username string) map[string]UserMediaState {
	s.userStateMu.RLock()
	defer s.userStateMu.RUnlock()
	src := s.userState[username]
	if len(src) == 0 {
		return nil
	}
	out := make(map[string]UserMediaState, len(src))
	for k, v := range src {
		out[k] = v
	}
	return out
}

func (s *Server) renameUserState(oldUsername, newUsername string) {
	if oldUsername == "" || newUsername == "" || oldUsername == newUsername {
		return
	}
	s.userStateMu.Lock()
	defer s.userStateMu.Unlock()
	if data, ok := s.userState[oldUsername]; ok {
		s.userState[newUsername] = data
		delete(s.userState, oldUsername)
		s.saveUserStateLocked()
	}
}

func (s *Server) deleteUserState(username string) {
	if username == "" {
		return
	}
	s.userStateMu.Lock()
	defer s.userStateMu.Unlock()
	if _, ok := s.userState[username]; ok {
		delete(s.userState, username)
		s.saveUserStateLocked()
	}
}

func sanitizeSeconds(v float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) || v < 0 {
		return 0
	}
	return math.Round(v*10) / 10
}

func (s *Server) handleUserState(w http.ResponseWriter, r *http.Request) {
	user, _, ok := s.getSessionUser(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Não autenticado"})
		return
	}

	switch r.Method {
	case http.MethodGet:
		states := s.getUserStatesCopy(user.Username)
		if states == nil {
			states = map[string]UserMediaState{}
		}
		writeJSON(w, http.StatusOK, UserStatesResponse{States: states})

	case http.MethodPut, http.MethodPost:
		var req UserStateUpdateRequest
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&req); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
			return
		}

		mediaPath := strings.TrimSpace(req.Path)
		if mediaPath == "" {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Caminho do vídeo obrigatório"})
			return
		}

		if _, _, status := s.authorizeMediaRequest(r, mediaPath); status != http.StatusOK {
			writeJSON(w, status, map[string]string{"error": "Acesso negado ao vídeo"})
			return
		}

		s.userStateMu.Lock()
		if s.userState == nil {
			s.userState = make(map[string]map[string]UserMediaState)
		}
		userMap := s.userState[user.Username]
		if userMap == nil {
			userMap = make(map[string]UserMediaState)
			s.userState[user.Username] = userMap
		}

		st := userMap[mediaPath]

		if req.Duration != nil {
			dur := sanitizeSeconds(*req.Duration)
			if dur > 0 {
				st.Duration = dur
			}
		}

		if req.Position != nil {
			pos := sanitizeSeconds(*req.Position)
			if st.Duration > 0 && pos > st.Duration {
				pos = st.Duration
			}
			if st.Duration > 0 && pos > 0 && (st.Duration-pos) <= resumeEndThresholdSeconds {
				st.Watched = true
				st.Position = 0
			} else {
				st.Position = pos
			}
		}

		if req.Watched != nil {
			st.Watched = *req.Watched
			if st.Watched && req.Position == nil {
				st.Position = 0
			}
		}

		if req.Liked != nil {
			st.Liked = *req.Liked
		}

		st.UpdatedAt = time.Now().UTC()

		if st.Position == 0 && !st.Watched && !st.Liked {
			delete(userMap, mediaPath)
			if len(userMap) == 0 {
				delete(s.userState, user.Username)
			}
		} else {
			userMap[mediaPath] = st
		}

		s.saveUserStateLocked()
		s.userStateMu.Unlock()

		writeJSON(w, http.StatusOK, st)

	default:
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
	}
}

var allowedThemes = map[string]bool{
	"dark":        true,
	"light":       true,
	"blue":        true,
	"green":       true,
	"dark-blue":   true,
	"light-blue":  true,
	"gold-copper": true,
}

func normalizeTheme(theme string) string {
	t := strings.ToLower(strings.TrimSpace(theme))
	if allowedThemes[t] {
		return t
	}
	return "dark"
}

type UserThemeRequest struct {
	Theme string `json:"theme"`
}

func (s *Server) handleUserTheme(w http.ResponseWriter, r *http.Request) {
	user, _, ok := s.getSessionUser(r)
	if !ok {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "Não autenticado"})
		return
	}
	if r.Method != http.MethodPut && r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	var req UserThemeRequest
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}

	theme := normalizeTheme(req.Theme)

	s.cfgMu.Lock()
	idx := -1
	for i := range s.cfg.Users {
		if s.cfg.Users[i].Username == user.Username {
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
	updated := prev
	updated.Theme = theme
	s.cfg.Users[idx] = updated
	if err := s.saveConfigLocked(); err != nil {
		s.cfg.Users[idx] = prev
		s.cfgMu.Unlock()
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao salvar configuração: " + err.Error()})
		return
	}
	s.cfgMu.Unlock()

	s.syncSessionsForUser(user.Username, &updated)
	writeJSON(w, http.StatusOK, map[string]string{"theme": theme})
}
