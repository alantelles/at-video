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

func TestCleanTitleForSearch(t *testing.T) {
	cases := []struct {
		raw      string
		wantQ    string
		wantYear string
	}{
		{
			raw:      "E.o.Vento.Levou.1939.720p.BluRay.x264.DUAL-WWW.BLUDV.COM",
			wantQ:    "E o Vento Levou",
			wantYear: "1939",
		},
		{
			raw:      "Divertida Mente 2 2024 WEB-DL 1080p x264 DUAL 5.1",
			wantQ:    "Divertida Mente 2",
			wantYear: "2024",
		},
		{
			raw:      "Florence Quem é Essa Mulher 1080p (2016) Dual Áudio BluRay -- By - Lucas Firmo",
			wantQ:    "Florence Quem é Essa Mulher",
			wantYear: "2016",
		},
		{
			raw:      "Blade.Runner.2049.2017.1080p.BluRay",
			wantQ:    "Blade Runner 2049",
			wantYear: "2017",
		},
		{
			raw:      "Enrolados",
			wantQ:    "Enrolados",
			wantYear: "",
		},
	}

	for _, tc := range cases {
		q, y := cleanTitleForSearch(tc.raw)
		if q != tc.wantQ || y != tc.wantYear {
			t.Errorf("cleanTitleForSearch(%q) = (%q, %q), want (%q, %q)", tc.raw, q, y, tc.wantQ, tc.wantYear)
		}
	}
}

func TestTMDBEnrichAndSelectLocalImages(t *testing.T) {
	mockTMDB := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/3/search/movie":
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tmdbSearchResponse{
				Results: []tmdbMovieResult{
					{
						ID:            42,
						Title:         "Matrix",
						OriginalTitle: "The Matrix",
						ReleaseDate:   "1999-03-31",
						Overview:      "Um hacker descobre a verdade.",
						VoteAverage:   8.7,
						PosterPath:    "/matrix_p.jpg",
						BackdropPath:  "/matrix_b.jpg",
					},
				},
			})
		case "/t/p/w500/matrix_p.jpg", "/t/p/w1280/matrix_b.jpg":
			w.Header().Set("Content-Type", "image/jpeg")
			_, _ = w.Write([]byte("fake-jpeg-bytes"))
		default:
			http.NotFound(w, r)
		}
	}))
	defer mockTMDB.Close()

	srv, _, _ := setupTestServer(t)
	srv.metadataDir = filepath.Join(t.TempDir(), "metadata")
	srv.tmdb = &TMDBClient{
		token:   "fake-v3-key",
		baseURL: mockTMDB.URL + "/3",
		imgBase: mockTMDB.URL + "/t/p",
		httpCli: mockTMDB.Client(),
	}
	handler := srv.routes()

	cookie := doLogin(t, handler, "admin", "123", "").Cookies()[0]

	// Enrich em lote
	req := httptest.NewRequest(http.MethodPost, "/api/metadata/enrich", nil)
	req.AddCookie(cookie)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 enrich, got %d: %s", rec.Code, rec.Body.String())
	}

	// Verifica se imagens foram salvas localmente
	for _, fname := range []string{"42_poster.jpg", "42_backdrop.jpg"} {
		if _, err := os.Stat(filepath.Join(srv.metadataDir, fname)); err != nil {
			t.Fatalf("expected local metadata image %s to exist: %v", fname, err)
		}
	}

	// /metadata/ exige autenticação
	req = httptest.NewRequest(http.MethodGet, "/metadata/42_poster.jpg", nil)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on /metadata/ without login, got %d", rec.Code)
	}

	// /metadata/ serve imagem local autenticado
	req = httptest.NewRequest(http.MethodGet, "/metadata/42_poster.jpg", nil)
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !bytes.Equal(rec.Body.Bytes(), []byte("fake-jpeg-bytes")) {
		t.Fatalf("unexpected /metadata/ response: %d", rec.Code)
	}

	// /metadata/ bloqueia traversal (raw: ServeMux responde 301; encoded: handler responde 403)
	req = httptest.NewRequest(http.MethodGet, "/metadata/../config.json", nil)
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden && rec.Code != http.StatusBadRequest && rec.Code != http.StatusMovedPermanently {
		t.Fatalf("expected 403/400/301 on /metadata/ traversal, got %d", rec.Code)
	}

	req = httptest.NewRequest(http.MethodGet, "/metadata/%2e%2e/config.json", nil)
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden && rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 403/400 on encoded /metadata/ traversal, got %d", rec.Code)
	}

	// Rescan deve preservar os metadados TMDB já obtidos
	if _, err := srv.rescanAll(); err != nil {
		t.Fatalf("rescan failed: %v", err)
	}
	found := false
	for _, it := range srv.catalog.Collections["filmes"] {
		if it.TMDBID == 42 && it.Cover == "/metadata/42_poster.jpg" && it.Backdrop == "/metadata/42_backdrop.jpg" {
			found = true
		}
	}
	if !found {
		t.Fatalf("expected TMDB metadata to be preserved after rescan, got %+v", srv.catalog.Collections["filmes"])
	}

	// Busca manual
	req = httptest.NewRequest(http.MethodGet, "/api/metadata/search?q=Matrix", nil)
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 search, got %d", rec.Code)
	}

	// Seleção manual
	targetPath := srv.catalog.Collections["filmes"][0].Path
	selBody, _ := json.Marshal(SelectMetadataRequest{
		Collection:   "filmes",
		Path:         targetPath,
		TMDBID:       42,
		Title:        "Matrix Manual",
		Year:         "1999",
		Overview:     "Sinopse manual",
		Rating:       8.7,
		PosterPath:   "/matrix_p.jpg",
		BackdropPath: "/matrix_b.jpg",
	})
	req = httptest.NewRequest(http.MethodPost, "/api/metadata/select", bytes.NewReader(selBody))
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 select, got %d: %s", rec.Code, rec.Body.String())
	}
}
