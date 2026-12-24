package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

var (
	subtitleExts = map[string]bool{
		".srt": true,
		".vtt": true,
	}

	textSubtitleCodecs = map[string]bool{
		"subrip":   true,
		"srt":      true,
		"ass":      true,
		"ssa":      true,
		"webvtt":   true,
		"mov_text": true,
		"text":     true,
		"tx3g":     true,
	}

	browserAudioCodecs = map[string]bool{
		"aac":    true,
		"mp3":    true,
		"opus":   true,
		"vorbis": true,
		"flac":   true,
	}

	srtTimestampRe = regexp.MustCompile(`(\d{2}:\d{2}:\d{2}),(\d{3})`)
)

type AudioTrackInfo struct {
	Index      int    `json:"index"`       // índice relativo entre faixas de áudio (0, 1, 2...)
	StreamIdx  int    `json:"stream_idx"`  // índice global do stream no ffprobe
	Codec      string `json:"codec"`
	Language   string `json:"language,omitempty"`
	Title      string `json:"title,omitempty"`
	Channels   int    `json:"channels,omitempty"`
	Default    bool   `json:"default,omitempty"`
	Label      string `json:"label"`
	Compatible bool   `json:"compatible"` // codec reproduzível nativamente em navegadores comuns
}

type SubtitleTrackInfo struct {
	ID         string `json:"id"`
	Source     string `json:"source"` // "external" | "embedded"
	StreamIdx  int    `json:"stream_idx,omitempty"`
	File       string `json:"file,omitempty"`
	Codec      string `json:"codec,omitempty"`
	Language   string `json:"language,omitempty"`
	Title      string `json:"title,omitempty"`
	Default    bool   `json:"default,omitempty"`
	Label      string `json:"label"`
	Supported  bool   `json:"supported"`
}

type MediaTracksResponse struct {
	Path                  string              `json:"path"`
	Duration              float64             `json:"duration,omitempty"`
	VideoCodec            string              `json:"video_codec,omitempty"`
	DisableVideoTranscode bool                `json:"disable_video_transcode"`
	AudioTracks           []AudioTrackInfo    `json:"audio_tracks"`
	Subtitles             []SubtitleTrackInfo `json:"subtitles"`
}

type ffprobeOutput struct {
	Streams []ffprobeStream `json:"streams"`
	Format  ffprobeFormat   `json:"format"`
}

type ffprobeFormat struct {
	Duration string `json:"duration"`
}

type ffprobeStream struct {
	Index       int               `json:"index"`
	CodecType   string            `json:"codec_type"`
	CodecName   string            `json:"codec_name"`
	Channels    int               `json:"channels"`
	Disposition map[string]int    `json:"disposition"`
	Tags        map[string]string `json:"tags"`
}

func (s *Server) resolveAuthorizedMediaPath(r *http.Request, rawURI string) (string, string, int) {
	colRoot, relInside, status := s.authorizeMediaRequest(r, rawURI)
	if status != http.StatusOK {
		return "", "", status
	}

	targetPath := filepath.Join(colRoot, filepath.FromSlash(relInside))
	absTarget, err := filepath.Abs(targetPath)
	if err != nil {
		return "", "", http.StatusForbidden
	}

	rootPrefix := colRoot
	if !strings.HasSuffix(rootPrefix, string(filepath.Separator)) {
		rootPrefix += string(filepath.Separator)
	}
	if !strings.HasPrefix(absTarget, rootPrefix) {
		return "", "", http.StatusForbidden
	}

	realRoot, errRoot := filepath.EvalSymlinks(colRoot)
	realTarget, errTarget := filepath.EvalSymlinks(absTarget)
	if errRoot == nil && errTarget == nil {
		realPrefix := realRoot
		if !strings.HasSuffix(realPrefix, string(filepath.Separator)) {
			realPrefix += string(filepath.Separator)
		}
		if !strings.HasPrefix(realTarget, realPrefix) {
			return "", "", http.StatusForbidden
		}
		absTarget = realTarget
	}

	info, err := os.Stat(absTarget)
	if err != nil || info.IsDir() {
		return "", "", http.StatusNotFound
	}

	return colRoot, absTarget, http.StatusOK
}

func getTag(tags map[string]string, keys ...string) string {
	for _, k := range keys {
		for tk, tv := range tags {
			if strings.EqualFold(tk, k) {
				if v := strings.TrimSpace(tv); v != "" {
					return v
				}
			}
		}
	}
	return ""
}

func languageLabel(code string) string {
	c := strings.ToLower(strings.TrimSpace(code))
	switch c {
	case "por", "pt", "pt-br", "pt_br", "pb", "pob":
		if strings.Contains(c, "br") || c == "pb" || c == "pob" {
			return "Português (BR)"
		}
		return "Português"
	case "pt-pt", "pt_pt":
		return "Português (PT)"
	case "eng", "en", "en-us", "en_us":
		return "Inglês"
	case "spa", "es":
		return "Espanhol"
	case "fra", "fre", "fr":
		return "Francês"
	case "deu", "ger", "de":
		return "Alemão"
	case "ita", "it":
		return "Italiano"
	case "jpn", "ja":
		return "Japonês"
	case "kor", "ko":
		return "Coreano"
	case "zho", "chi", "zh":
		return "Chinês"
	case "rus", "ru":
		return "Russo"
	case "und", "":
		return ""
	default:
		return strings.ToUpper(code)
	}
}

func buildTrackLabel(idx int, kind, title, lang, codec string, channels int) string {
	parts := make([]string, 0, 3)
	langName := languageLabel(lang)
	if langName != "" {
		parts = append(parts, langName)
	}
	if title != "" && !strings.EqualFold(title, langName) {
		parts = append(parts, title)
	}
	if len(parts) == 0 {
		parts = append(parts, fmt.Sprintf("%s %d", kind, idx+1))
	}
	if channels > 0 {
		if channels == 2 {
			parts = append(parts, "Stereo")
		} else if channels == 6 {
			parts = append(parts, "5.1")
		} else if channels == 8 {
			parts = append(parts, "7.1")
		}
	}
	if codec != "" && kind == "Áudio" {
		parts = append(parts, strings.ToUpper(codec))
	}
	return strings.Join(parts, " • ")
}

func findExternalSubtitles(videoAbsPath string) []SubtitleTrackInfo {
	dir := filepath.Dir(videoAbsPath)
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}

	videoName := filepath.Base(videoAbsPath)
	videoBase := strings.ToLower(strings.TrimSuffix(videoName, filepath.Ext(videoName)))
	videoCount := 0
	for _, e := range entries {
		if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		if videoExts[strings.ToLower(filepath.Ext(e.Name()))] {
			videoCount++
		}
	}

	subs := make([]SubtitleTrackInfo, 0)
	for _, e := range entries {
		if e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		name := e.Name()
		ext := strings.ToLower(filepath.Ext(name))
		if !subtitleExts[ext] {
			continue
		}
		base := strings.TrimSuffix(name, filepath.Ext(name))
		baseLower := strings.ToLower(base)

		matched := false
		suffix := ""
		if baseLower == videoBase {
			matched = true
		} else if strings.HasPrefix(baseLower, videoBase+".") || strings.HasPrefix(baseLower, videoBase+"-") || strings.HasPrefix(baseLower, videoBase+"_") {
			matched = true
			suffix = strings.Trim(base[len(videoBase):], ".-_ ")
		} else if videoCount == 1 {
			matched = true
			suffix = base
		}
		if !matched {
			continue
		}

		lang := suffix
		label := languageLabel(suffix)
		if label == "" {
			if suffix != "" {
				label = suffix
			} else {
				label = "Legenda externa"
			}
		}
		label = label + " (externa)"

		subs = append(subs, SubtitleTrackInfo{
			ID:        "ext:" + name,
			Source:    "external",
			File:      name,
			Codec:     strings.TrimPrefix(ext, "."),
			Language:  lang,
			Label:     label,
			Supported: true,
		})
	}

	sort.Slice(subs, func(i, j int) bool {
		return strings.ToLower(subs[i].File) < strings.ToLower(subs[j].File)
	})
	return subs
}

func probeMedia(ctx context.Context, absPath string) (*ffprobeOutput, error) {
	cmd := exec.CommandContext(ctx, "ffprobe",
		"-v", "error",
		"-print_format", "json",
		"-show_format",
		"-show_streams",
		absPath,
	)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("ffprobe falhou: %w (%s)", err, strings.TrimSpace(stderr.String()))
	}

	var out ffprobeOutput
	if err := json.Unmarshal(stdout.Bytes(), &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func parseTracksFromProbe(probe *ffprobeOutput) (videoCodec string, duration float64, audio []AudioTrackInfo, subs []SubtitleTrackInfo) {
	if probe == nil {
		return "", 0, nil, nil
	}
	if probe.Format.Duration != "" {
		if d, err := strconv.ParseFloat(probe.Format.Duration, 64); err == nil {
			duration = d
		}
	}

	audioIdx := 0
	subIdx := 0
	for _, st := range probe.Streams {
		switch st.CodecType {
		case "video":
			if videoCodec == "" {
				videoCodec = strings.ToLower(st.CodecName)
			}
		case "audio":
			lang := getTag(st.Tags, "language")
			title := getTag(st.Tags, "title")
			codec := strings.ToLower(st.CodecName)
			isDefault := st.Disposition["default"] == 1
			audio = append(audio, AudioTrackInfo{
				Index:      audioIdx,
				StreamIdx:  st.Index,
				Codec:      codec,
				Language:   lang,
				Title:      title,
				Channels:   st.Channels,
				Default:    isDefault,
				Label:      buildTrackLabel(audioIdx, "Áudio", title, lang, codec, st.Channels),
				Compatible: browserAudioCodecs[codec] && st.Channels <= 2,
			})
			audioIdx++
		case "subtitle":
			lang := getTag(st.Tags, "language")
			title := getTag(st.Tags, "title")
			codec := strings.ToLower(st.CodecName)
			supported := textSubtitleCodecs[codec]
			label := buildTrackLabel(subIdx, "Legenda", title, lang, codec, 0)
			if !supported {
				label += " (imagem - não suportada)"
			}
			subs = append(subs, SubtitleTrackInfo{
				ID:        fmt.Sprintf("emb:%d", st.Index),
				Source:    "embedded",
				StreamIdx: st.Index,
				Codec:     codec,
				Language:  lang,
				Title:     title,
				Default:   st.Disposition["default"] == 1,
				Label:     label,
				Supported: supported,
			})
			subIdx++
		}
	}
	return videoCodec, duration, audio, subs
}

func convertSRTToWebVTT(data []byte) []byte {
	// Remove BOM UTF-8 se existir e normaliza quebras de linha
	s := strings.TrimPrefix(string(data), "\ufeff")
	s = strings.ReplaceAll(s, "\r\n", "\n")
	s = strings.ReplaceAll(s, "\r", "\n")
	s = srtTimestampRe.ReplaceAllString(s, "$1.$2")
	if !strings.HasPrefix(strings.TrimLeft(s, " \t\n"), "WEBVTT") {
		s = "WEBVTT\n\n" + strings.TrimLeft(s, "\n")
	}
	return []byte(s)
}

func (s *Server) handleMediaTracks(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}

	rawPath := r.URL.Query().Get("path")
	_, absTarget, status := s.resolveAuthorizedMediaPath(r, rawPath)
	if status != http.StatusOK {
		writeJSON(w, status, map[string]string{"error": http.StatusText(status)})
		return
	}

	resp := MediaTracksResponse{
		Path:                  rawPath,
		DisableVideoTranscode: s.isVideoTranscodeDisabled(),
		AudioTracks:           []AudioTrackInfo{},
		Subtitles:             []SubtitleTrackInfo{},
	}

	extSubs := findExternalSubtitles(absTarget)
	resp.Subtitles = append(resp.Subtitles, extSubs...)

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	probe, err := probeMedia(ctx, absTarget)
	if err != nil {
		log.Printf("aviso: ffprobe falhou para %s: %v", absTarget, err)
	} else {
		videoCodec, duration, audioTracks, embSubs := parseTracksFromProbe(probe)
		resp.VideoCodec = videoCodec
		resp.Duration = duration
		if duration > 0 {
			s.updateCatalogItem(rawPath, func(it *VideoItem) {
				if it.Duration == 0 {
					it.Duration = duration
				}
			})
		}
		if audioTracks != nil {
			resp.AudioTracks = audioTracks
		}
		if embSubs != nil {
			resp.Subtitles = append(resp.Subtitles, embSubs...)
		}
	}

	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) subtitleCachePath(absVideo string, streamIdx int) string {
	dir := filepath.Join(s.metadataDir, "subtitles")
	var size int64
	var modTime int64
	if info, err := os.Stat(absVideo); err == nil {
		size = info.Size()
		modTime = info.ModTime().Unix()
	}
	key := fmt.Sprintf("%s|%d|%d|%d", absVideo, size, modTime, streamIdx)
	sum := sha256.Sum256([]byte(key))
	return filepath.Join(dir, hex.EncodeToString(sum[:16])+".vtt")
}

func (s *Server) extractEmbeddedSubtitle(ctx context.Context, absVideo string, streamIdx int, cachePath string) ([]byte, error) {
	cmd := exec.CommandContext(ctx, "ffmpeg",
		"-nostdin",
		"-v", "error",
		"-i", absVideo,
		"-vn", "-an", "-dn",
		"-map", fmt.Sprintf("0:%d", streamIdx),
		"-f", "webvtt",
		"-",
	)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, fmt.Errorf("erro ao criar pipe: %w", err)
	}
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("erro ao iniciar ffmpeg: %w", err)
	}
	var out bytes.Buffer
	_, _ = io.Copy(&out, stdout)
	if err := cmd.Wait(); err != nil {
		return nil, fmt.Errorf("%w (%s)", err, strings.TrimSpace(stderr.String()))
	}
	vttBytes := out.Bytes()
	if len(vttBytes) > 0 && cachePath != "" {
		if mkErr := os.MkdirAll(filepath.Dir(cachePath), 0o755); mkErr == nil {
			tmp := cachePath + ".tmp"
			if wErr := os.WriteFile(tmp, vttBytes, 0o644); wErr == nil {
				_ = os.Rename(tmp, cachePath)
			}
		}
	}
	return vttBytes, nil
}

func (s *Server) mediaURLToAbsPath(mediaURL string) (string, error) {
	colName, relInside, ok := validateMediaURI(mediaURL)
	if !ok {
		return "", fmt.Errorf("URI de mídia inválida: %s", mediaURL)
	}
	s.cfgMu.RLock()
	colRoot, exists := s.collections[colName]
	s.cfgMu.RUnlock()
	if !exists {
		return "", fmt.Errorf("coleção não encontrada: %s", colName)
	}
	target := filepath.Join(colRoot, filepath.FromSlash(relInside))
	absTarget, err := filepath.Abs(target)
	if err != nil {
		return "", err
	}
	if info, err := os.Stat(absTarget); err != nil || info.IsDir() {
		return "", fmt.Errorf("arquivo não encontrado: %s", absTarget)
	}
	return absTarget, nil
}

func pickThumbnailTimestamp(duration float64) float64 {
	if duration <= 0 {
		return 10.0
	}
	if duration < 10.0 {
		return duration * 0.5
	}
	ts := duration * 0.1
	if ts < 5.0 {
		return 5.0
	}
	if ts > 600.0 {
		return 600.0
	}
	return ts
}

func (s *Server) ensureThumbnailForItem(item *VideoItem) bool {
	if item == nil || item.Cover != "" {
		return false
	}
	absVideo, err := s.mediaURLToAbsPath(item.Path)
	if err != nil {
		return false
	}
	info, err := os.Stat(absVideo)
	if err != nil || info.IsDir() {
		return false
	}

	key := fmt.Sprintf("%s|%d|%d", absVideo, info.Size(), info.ModTime().Unix())
	sum := sha256.Sum256([]byte(key))
	thumbName := "thumb_" + hex.EncodeToString(sum[:8]) + ".jpg"
	thumbPath := filepath.Join(s.metadataDir, thumbName)
	thumbURL := "/metadata/" + thumbName

	if existing, err := os.Stat(thumbPath); err == nil && existing.Size() > 0 {
		item.Cover = thumbURL
		return false
	}

	if err := os.MkdirAll(s.metadataDir, 0o755); err != nil {
		return false
	}

	ts := pickThumbnailTimestamp(item.Duration)
	tmpPath := thumbPath + ".tmp.jpg"
	_ = os.Remove(tmpPath)

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ffmpeg",
		"-nostdin", "-y", "-v", "error",
		"-ss", fmt.Sprintf("%.2f", ts),
		"-i", absVideo,
		"-frames:v", "1",
		"-vf", "scale='min(640,iw)':-2",
		"-q:v", "4",
		"-f", "image2",
		tmpPath,
	)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		_ = os.Remove(tmpPath)
		// Fallback para início do vídeo se o seek falhar em arquivo muito curto
		ctx2, cancel2 := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel2()
		cmd2 := exec.CommandContext(ctx2, "ffmpeg",
			"-nostdin", "-y", "-v", "error",
			"-i", absVideo,
			"-frames:v", "1",
			"-vf", "scale='min(640,iw)':-2",
			"-q:v", "4",
			"-f", "image2",
			tmpPath,
		)
		var stderr2 bytes.Buffer
		cmd2.Stderr = &stderr2
		if err2 := cmd2.Run(); err2 != nil {
			_ = os.Remove(tmpPath)
			log.Printf("[rescan] aviso: falha ao extrair thumbnail de %s: %v (%s)", filepath.Base(absVideo), err2, strings.TrimSpace(stderr2.String()))
			return false
		}
	}

	outInfo, err := os.Stat(tmpPath)
	if err != nil || outInfo.Size() == 0 {
		_ = os.Remove(tmpPath)
		return false
	}
	if err := os.Rename(tmpPath, thumbPath); err != nil {
		_ = os.Remove(tmpPath)
		return false
	}

	item.Cover = thumbURL
	return true
}

func (s *Server) extractAllSubtitles(collectionFilter string) (videosChecked, extracted, skipped, failed int) {
	s.catalogMu.RLock()
	colNames := make([]string, 0, len(s.catalog.Collections))
	for name := range s.catalog.Collections {
		if collectionFilter != "" && name != collectionFilter {
			continue
		}
		colNames = append(colNames, name)
	}
	sort.Strings(colNames)
	snapshot := make(map[string][]VideoItem, len(colNames))
	for _, name := range colNames {
		items := make([]VideoItem, len(s.catalog.Collections[name]))
		copy(items, s.catalog.Collections[name])
		snapshot[name] = items
	}
	s.catalogMu.RUnlock()

	if len(colNames) == 0 {
		if collectionFilter != "" {
			log.Printf("Nenhuma coleção encontrada com o nome %q.", collectionFilter)
		} else {
			log.Printf("Nenhuma coleção no catálogo para extrair legendas.")
		}
		return 0, 0, 0, 0
	}

	for _, colName := range colNames {
		items := snapshot[colName]
		log.Printf("Verificando coleção %q (%d vídeos)...", colName, len(items))
		for _, item := range items {
			videosChecked++
			absVideo, err := s.mediaURLToAbsPath(item.Path)
			if err != nil {
				log.Printf("  [erro] %s: %v", item.Title, err)
				failed++
				continue
			}

			probeCtx, probeCancel := context.WithTimeout(context.Background(), 30*time.Second)
			probe, err := probeMedia(probeCtx, absVideo)
			probeCancel()
			if err != nil {
				log.Printf("  [erro] ffprobe falhou para %s: %v", filepath.Base(absVideo), err)
				failed++
				continue
			}

			_, _, _, embSubs := parseTracksFromProbe(probe)
			for _, sub := range embSubs {
				if !sub.Supported {
					continue
				}
				cachePath := s.subtitleCachePath(absVideo, sub.StreamIdx)
				if info, err := os.Stat(cachePath); err == nil && info.Size() > 0 {
					skipped++
					continue
				}

				log.Printf("  [extraindo] %s | stream %d (%s)...", filepath.Base(absVideo), sub.StreamIdx, sub.Label)
				extCtx, extCancel := context.WithTimeout(context.Background(), 10*time.Minute)
				vttBytes, err := s.extractEmbeddedSubtitle(extCtx, absVideo, sub.StreamIdx, cachePath)
				extCancel()
				if err != nil {
					log.Printf("  [erro] %s | stream %d: %v", filepath.Base(absVideo), sub.StreamIdx, err)
					failed++
					continue
				}
				log.Printf("  [ok] %s | stream %d (%d bytes)", filepath.Base(absVideo), sub.StreamIdx, len(vttBytes))
				extracted++
			}
		}
	}
	return videosChecked, extracted, skipped, failed
}

func (s *Server) handleMediaSubtitle(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Método não permitido", http.StatusMethodNotAllowed)
		return
	}

	rawPath := r.URL.Query().Get("path")
	_, absVideo, status := s.resolveAuthorizedMediaPath(r, rawPath)
	if status != http.StatusOK {
		http.Error(w, http.StatusText(status), status)
		return
	}

	source := r.URL.Query().Get("source")
	switch source {
	case "external":
		fileName := r.URL.Query().Get("file")
		if fileName == "" || filepath.Base(fileName) != fileName || strings.ContainsAny(fileName, `/\`) {
			http.Error(w, "Arquivo de legenda inválido", http.StatusBadRequest)
			return
		}
		ext := strings.ToLower(filepath.Ext(fileName))
		if !subtitleExts[ext] {
			http.Error(w, "Formato de legenda não suportado", http.StatusBadRequest)
			return
		}
		subPath := filepath.Join(filepath.Dir(absVideo), fileName)
		data, err := os.ReadFile(subPath)
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				http.NotFound(w, r)
				return
			}
			http.Error(w, "Erro ao ler legenda", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "text/vtt; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		if ext == ".srt" {
			_, _ = w.Write(convertSRTToWebVTT(data))
		} else {
			_, _ = w.Write(data)
		}
		return

	case "embedded":
		idxStr := r.URL.Query().Get("index")
		streamIdx, err := strconv.Atoi(idxStr)
		if err != nil || streamIdx < 0 {
			http.Error(w, "Índice de legenda inválido", http.StatusBadRequest)
			return
		}

		cachePath := s.subtitleCachePath(absVideo, streamIdx)
		if cached, err := os.ReadFile(cachePath); err == nil && len(cached) > 0 {
			w.Header().Set("Content-Type", "text/vtt; charset=utf-8")
			w.Header().Set("Cache-Control", "public, max-age=3600")
			_, _ = w.Write(cached)
			return
		}

		ctx, cancel := context.WithTimeout(r.Context(), 5*time.Minute)
		defer cancel()
		vttBytes, err := s.extractEmbeddedSubtitle(ctx, absVideo, streamIdx, cachePath)
		if err != nil {
			log.Printf("erro ffmpeg legenda %s stream %d: %v", absVideo, streamIdx, err)
			http.Error(w, "Não foi possível extrair esta legenda", http.StatusUnprocessableEntity)
			return
		}
		log.Printf("legenda extraída %s stream %d (%d bytes)", filepath.Base(absVideo), streamIdx, len(vttBytes))
		w.Header().Set("Content-Type", "text/vtt; charset=utf-8")
		w.Header().Set("Cache-Control", "public, max-age=3600")
		_, _ = w.Write(vttBytes)
		return

	default:
		http.Error(w, "Origem de legenda inválida", http.StatusBadRequest)
	}
}

func (s *Server) handleMediaStream(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Método não permitido", http.StatusMethodNotAllowed)
		return
	}

	rawPath := r.URL.Query().Get("path")
	_, absVideo, status := s.resolveAuthorizedMediaPath(r, rawPath)
	if status != http.StatusOK {
		http.Error(w, http.StatusText(status), status)
		return
	}

	audioIdx := 0
	if rawAudio := strings.TrimSpace(r.URL.Query().Get("audio")); rawAudio != "" {
		parsed, err := strconv.Atoi(rawAudio)
		if err != nil || parsed < 0 {
			http.Error(w, "Faixa de áudio inválida", http.StatusBadRequest)
			return
		}
		audioIdx = parsed
	}

	startSec := 0.0
	if rawStart := strings.TrimSpace(r.URL.Query().Get("start")); rawStart != "" {
		parsed, err := strconv.ParseFloat(rawStart, 64)
		if err == nil && parsed > 0 {
			startSec = parsed
		}
	}

	probeCtx, probeCancel := context.WithTimeout(r.Context(), 10*time.Second)
	probe, probeErr := probeMedia(probeCtx, absVideo)
	probeCancel()

	videoCodec := ""
	audioCodec := ""
	audioChannels := 0
	if probeErr == nil {
		var audioTracks []AudioTrackInfo
		videoCodec, _, audioTracks, _ = parseTracksFromProbe(probe)
		if audioIdx >= len(audioTracks) {
			http.Error(w, "Faixa de áudio não encontrada", http.StatusBadRequest)
			return
		}
		audioCodec = audioTracks[audioIdx].Codec
		audioChannels = audioTracks[audioIdx].Channels
	}

	args := []string{"-nostdin", "-v", "error"}
	if startSec > 0 {
		args = append(args, "-ss", fmt.Sprintf("%.3f", startSec), "-noaccurate_seek")
	}
	args = append(args,
		"-i", absVideo,
		"-map", "0:v:0",
		"-map", fmt.Sprintf("0:a:%d", audioIdx),
		"-sn",
		"-avoid_negative_ts", "make_zero",
	)

	if videoCodec == "h264" || videoCodec == "" {
		args = append(args, "-c:v", "copy")
	} else {
		if s.isVideoTranscodeDisabled() {
			writeJSON(w, http.StatusUnprocessableEntity, map[string]string{
				"error":       "Transcode de vídeo desabilitado pelo administrador",
				"code":        "video_transcode_disabled",
				"video_codec": videoCodec,
			})
			return
		}
		args = append(args, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p")
	}

	if audioCodec == "aac" && audioChannels > 0 && audioChannels <= 2 {
		args = append(args, "-c:a", "copy")
	} else {
		args = append(args, "-c:a", "aac", "-ac", "2", "-b:a", "192k")
	}

	args = append(args,
		"-f", "mp4",
		"-movflags", "frag_keyframe+empty_moov+default_base_moof",
		"pipe:1",
	)

	cmd := exec.CommandContext(r.Context(), "ffmpeg", args...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		http.Error(w, "Erro ao iniciar stream", http.StatusInternalServerError)
		return
	}
	if err := cmd.Start(); err != nil {
		http.Error(w, "Erro ao executar ffmpeg", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "video/mp4")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)

	_, _ = io.Copy(w, stdout)
	if err := cmd.Wait(); err != nil && r.Context().Err() == nil {
		log.Printf("aviso: ffmpeg stream encerrou com erro para %s: %v (%s)", absVideo, err, strings.TrimSpace(stderr.String()))
	}
}
