package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func setupTestServer(t *testing.T) (*Server, string, string) {
	t.Helper()
	tmpDir := t.TempDir()
	filmesRoot := filepath.Join(tmpDir, "disk1", "filmes")
	infantilRoot := filepath.Join(tmpDir, "disk2", "infantil")
	frontendRoot := filepath.Join(tmpDir, "frontend")
	cachePath := filepath.Join(tmpDir, "catalog-cache.json")

	mustWrite := func(base, rel, content string) {
		t.Helper()
		full := filepath.Join(base, rel)
		if err := os.MkdirAll(filepath.Dir(full), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(full, []byte(content), 0o644); err != nil {
			t.Fatal(err)
		}
	}

	mustWrite(filmesRoot, "Filme Teste/video.mp4", "mp4-data")
	mustWrite(filmesRoot, "Filme Teste/cover.jpg", "jpg-data")
	mustWrite(filmesRoot, "acao/sub/Matrix.mkv", "mkv-data")
	mustWrite(filmesRoot, "acao/sub/Matrix.webp", "webp-data")
	mustWrite(infantilRoot, "Desenho Teste/episodio.webm", "webm-data")
	mustWrite(infantilRoot, "Desenho Teste/poster.png", "png-data")

	if err := os.MkdirAll(frontendRoot, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(frontendRoot, "index.html"), []byte("<h1>ok</h1>"), 0o644); err != nil {
		t.Fatal(err)
	}

	collections := map[string]string{
		"filmes":   filmesRoot,
		"infantil": infantilRoot,
	}
	order := []string{"filmes", "infantil"}

	cfg := Config{
		FrontendRoot: frontendRoot,
		CatalogCache: cachePath,
		Port:         "8096",
		SecureCookie: false,
		Collections: []CollectionConfig{
			{Name: "filmes", Path: filmesRoot},
			{Name: "infantil", Path: infantilRoot},
		},
		Users: []User{
			{Username: "admin", Password: "123", Role: "admin", Collections: []string{"filmes", "infantil"}},
			{Username: "kids", Password: "123", Role: "viewer", Collections: []string{"infantil"}},
		},
	}

	srv := newServer(cfg, frontendRoot, cachePath, collections, order)
	srv.initCatalog()
	return srv, filmesRoot, cachePath
}

func doLogin(t *testing.T, handler http.Handler, username, password, proto string) *http.Response {
	t.Helper()
	body, _ := json.Marshal(map[string]string{"username": username, "password": password})
	req := httptest.NewRequest(http.MethodPost, "/api/login", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if proto != "" {
		req.Header.Set("X-Forwarded-Proto", proto)
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec.Result()
}

func TestCatalogCacheAndRescan(t *testing.T) {
	srv, filmesRoot, cachePath := setupTestServer(t)
	handler := srv.routes()

	// Cache deve ter sido persistido na inicialização
	if _, err := os.Stat(cachePath); err != nil {
		t.Fatalf("expected catalog cache file to exist: %v", err)
	}

	// Sem login -> 401
	req := httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 unauthenticated, got %d", rec.Code)
	}

	// Login como admin
	loginResp := doLogin(t, handler, "admin", "123", "https")
	if loginResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 login, got %d", loginResp.StatusCode)
	}
	cookie := loginResp.Cookies()[0]
	if !cookie.Secure {
		t.Error("expected Secure cookie when X-Forwarded-Proto is https")
	}

	fetchCatalog := func() CatalogResponse {
		t.Helper()
		r := httptest.NewRequest(http.MethodGet, "/api/catalog", nil)
		r.AddCookie(cookie)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 catalog, got %d", w.Code)
		}
		var cat CatalogResponse
		if err := json.Unmarshal(w.Body.Bytes(), &cat); err != nil {
			t.Fatalf("invalid json: %v", err)
		}
		return cat
	}

	catalog := fetchCatalog()
	if catalog.Username != "admin" {
		t.Fatalf("expected username admin, got %q", catalog.Username)
	}
	if len(catalog.Collections) != 2 {
		t.Fatalf("expected 2 collections, got %d", len(catalog.Collections))
	}
	if len(catalog.Collections[0].Items) != 2 {
		t.Fatalf("expected 2 flat items in filmes, got %d", len(catalog.Collections[0].Items))
	}
	if catalog.Collections[0].Items[1].Title != "Matrix" || catalog.Collections[0].Items[1].Cover != "/media/filmes/acao/sub/Matrix.webp" {
		t.Fatalf("unexpected Matrix item: %+v", catalog.Collections[0].Items[1])
	}

	// Adiciona novo filme no disco — não deve aparecer antes do rescan
	newMovie := filepath.Join(filmesRoot, "Novo.mp4")
	if err := os.WriteFile(newMovie, []byte("new-mp4"), 0o644); err != nil {
		t.Fatal(err)
	}

	catalogBefore := fetchCatalog()
	if len(catalogBefore.Collections[0].Items) != 2 {
		t.Fatalf("expected cache to still have 2 items before rescan, got %d", len(catalogBefore.Collections[0].Items))
	}

	// Rescan sem login -> 401
	req = httptest.NewRequest(http.MethodPost, "/api/rescan", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 rescan unauthenticated, got %d", rec.Code)
	}

	// Rescan autenticado -> 200 e atualiza catálogo + cache
	req = httptest.NewRequest(http.MethodPost, "/api/rescan", nil)
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 rescan, got %d", rec.Code)
	}

	catalogAfter := fetchCatalog()
	if len(catalogAfter.Collections[0].Items) != 3 {
		t.Fatalf("expected 3 items after rescan, got %d", len(catalogAfter.Collections[0].Items))
	}

	// Nova instância do servidor carregando o cache persistido
	srv2 := newServer(srv.cfg, srv.frontendRoot, cachePath, srv.collections, srv.collectionOrder)
	if err := srv2.loadCatalogCache(); err != nil {
		t.Fatalf("expected cache load to succeed: %v", err)
	}
	if len(srv2.catalog.Collections["filmes"]) != 3 {
		t.Fatalf("expected reloaded cache to have 3 filmes, got %d", len(srv2.catalog.Collections["filmes"]))
	}
}

func TestAuthAndMediaProtection(t *testing.T) {
	srv, _, _ := setupTestServer(t)
	handler := srv.routes()

	loginResp := doLogin(t, handler, "kids", "123", "")
	if loginResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 login kids, got %d", loginResp.StatusCode)
	}
	cookie := loginResp.Cookies()[0]
	if cookie.Secure {
		t.Error("expected non-Secure cookie on plain HTTP")
	}

	cases := []struct {
		name string
		uri  string
		want int
	}{
		{"allowed infantil", "/media/infantil/Desenho%20Teste/episodio.webm", http.StatusOK},
		{"allowed with query", "/media/infantil/Desenho%20Teste/poster.png?v=1", http.StatusOK},
		{"forbidden filmes", "/media/filmes/Filme%20Teste/video.mp4", http.StatusForbidden},
		{"traversal raw", "/media/infantil/../filmes/Filme%20Teste/video.mp4", http.StatusForbidden},
		{"traversal encoded", "/media/infantil/%2e%2e/filmes/Filme%20Teste/video.mp4", http.StatusForbidden},
		{"double slash", "/media//filmes/Filme%20Teste/video.mp4", http.StatusForbidden},
		{"collection root only", "/media/infantil/", http.StatusForbidden},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/_auth", nil)
			req.AddCookie(cookie)
			req.Header.Set("X-Original-URI", tc.uri)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Errorf("_auth(%s) = %d, want %d", tc.uri, rec.Code, tc.want)
			}
		})
	}

	// /media/ direto como kids
	req := httptest.NewRequest(http.MethodGet, "/media/infantil/Desenho%20Teste/episodio.webm", nil)
	req.AddCookie(cookie)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 serving infantil media, got %d", rec.Code)
	}

	req = httptest.NewRequest(http.MethodGet, "/media/filmes/Filme%20Teste/video.mp4", nil)
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 serving filmes media to kids, got %d", rec.Code)
	}

	// Logout
	req = httptest.NewRequest(http.MethodPost, "/api/logout", nil)
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 logout, got %d", rec.Code)
	}

	req = httptest.NewRequest(http.MethodGet, "/_auth", nil)
	req.AddCookie(cookie)
	req.Header.Set("X-Original-URI", "/media/infantil/Desenho%20Teste/episodio.webm")
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 after logout, got %d", rec.Code)
	}
}
