package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

type ConversionProgress struct {
	Phase      string  `json:"phase"`       // "queued", "subtitles", "converting", "validating"
	Percent    float64 `json:"percent"`     // 0..100
	Speed      string  `json:"speed,omitempty"`
	ETASeconds int     `json:"eta_seconds,omitempty"`
}

func (s *Server) setConversionProgress(mediaPath string, p ConversionProgress) {
	s.convertProgMu.Lock()
	if s.convertProgress == nil {
		s.convertProgress = make(map[string]ConversionProgress)
	}
	s.convertProgress[mediaPath] = p
	s.convertProgMu.Unlock()
}

func (s *Server) clearConversionProgress(mediaPath string) {
	s.convertProgMu.Lock()
	if s.convertProgress != nil {
		delete(s.convertProgress, mediaPath)
	}
	s.convertProgMu.Unlock()
}

func (s *Server) getConversionProgress(mediaPath string) (ConversionProgress, bool) {
	s.convertProgMu.RLock()
	p, ok := s.convertProgress[mediaPath]
	s.convertProgMu.RUnlock()
	return p, ok
}

func parseFFmpegSpeed(raw string) float64 {
	s := strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(raw), "x"))
	if s == "" || s == "N/A" {
		return 0
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil || v <= 0 {
		return 0
	}
	return v
}

func computeProgressFromValues(origDur float64, outTimeUS int64, speedStr string) ConversionProgress {
	p := ConversionProgress{
		Phase: "converting",
		Speed: strings.TrimSpace(speedStr),
	}
	if p.Speed == "N/A" {
		p.Speed = ""
	}
	outSec := float64(outTimeUS) / 1_000_000.0
	if origDur > 0 && outSec >= 0 {
		pct := (outSec / origDur) * 100.0
		if pct > 99.9 {
			pct = 99.9
		}
		if pct < 0 {
			pct = 0
		}
		p.Percent = math.Round(pct*10) / 10
		if speedVal := parseFFmpegSpeed(p.Speed); speedVal > 0 && origDur > outSec {
			p.ETASeconds = int(math.Round((origDur - outSec) / speedVal))
		}
	}
	return p
}

var (
	browserVideoExts = map[string]bool{
		".mp4":  true,
		".m4v":  true,
		".webm": true,
		".ogv":  true,
	}

	browserVideoCodecs = map[string]bool{
		"h264": true,
		"vp8":  true,
		"vp9":  true,
		"av1":  true,
	}
)

func isBrowserCompatible(ext, videoCodec string) bool {
	ext = strings.ToLower(ext)
	videoCodec = strings.ToLower(strings.TrimSpace(videoCodec))
	if ext == ".avi" || ext == ".wmv" || ext == ".flv" {
		return false
	}
	if videoCodec == "" {
		return browserVideoExts[ext]
	}
	if !browserVideoCodecs[videoCodec] {
		return false
	}
	// MKV com H.264 costuma tocar em navegadores modernos, mas MP4/WebM é garantido;
	// consideramos incompatível apenas se o codec não for suportado ou se for AVI.
	return true
}

func (s *Server) backupsRootDir() string {
	s.cfgMu.RLock()
	raw := strings.TrimSpace(s.cfg.BackupDir)
	s.cfgMu.RUnlock()
	if raw != "" {
		if filepath.IsAbs(raw) {
			return raw
		}
		return filepath.Join(s.configBaseDir(), raw)
	}
	return filepath.Join(s.metadataDir, "originals")
}

func (s *Server) computeBackupPath(colName, relInside string) string {
	return filepath.Join(s.backupsRootDir(), colName, filepath.FromSlash(relInside))
}

func moveFileCrossFS(src, dst string) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	if err := os.Rename(src, dst); err == nil {
		return nil
	}
	// Fallback caso origem e backup estejam em filesystems diferentes.
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	tmp := dst + ".tmp"
	out, err := os.Create(tmp)
	if err != nil {
		return err
	}
	if _, err := out.ReadFrom(in); err != nil {
		out.Close()
		_ = os.Remove(tmp)
		return err
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	if err := os.Rename(tmp, dst); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return os.Remove(src)
}

func (s *Server) probeCompatibilityForItem(item *VideoItem) {
	ext := strings.ToLower(filepath.Ext(item.Path))
	if ext == ".avi" {
		item.VideoCodec = "avi"
		item.Incompatible = true
		return
	}
	absPath, err := s.mediaURLToAbsPath(item.Path)
	if err != nil {
		item.Incompatible = !browserVideoExts[ext]
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	probe, err := probeMedia(ctx, absPath)
	if err != nil {
		log.Printf("[rescan] aviso: ffprobe falhou para %s: %v", filepath.Base(absPath), err)
		item.Incompatible = !browserVideoExts[ext]
		return
	}
	vcodec, dur, _, _ := parseTracksFromProbe(probe)
	item.VideoCodec = vcodec
	if dur > 0 {
		item.Duration = dur
	}
	item.Incompatible = !isBrowserCompatible(ext, vcodec)
}

func (s *Server) updateCatalogItem(mediaPath string, fn func(*VideoItem)) bool {
	s.catalogMu.Lock()
	found := false
	for colName, items := range s.catalog.Collections {
		for i := range items {
			if items[i].Path == mediaPath {
				fn(&s.catalog.Collections[colName][i])
				found = true
				break
			}
		}
		if found {
			break
		}
	}
	var snapshot CatalogCacheFile
	if found {
		s.catalog.UpdatedAt = time.Now().UTC()
		snapshot = s.catalog
	}
	s.catalogMu.Unlock()
	if found {
		_ = s.saveCatalogCache(snapshot)
	}
	return found
}

func (s *Server) extractTextSubtitlesToSidecar(absVideo, outputBaseNoExt string) {
	probeCtx, probeCancel := context.WithTimeout(context.Background(), 30*time.Second)
	probe, err := probeMedia(probeCtx, absVideo)
	probeCancel()
	if err != nil {
		return
	}
	_, _, _, embSubs := parseTracksFromProbe(probe)
	for i, sub := range embSubs {
		if !sub.Supported {
			continue
		}
		suffix := strings.TrimSpace(sub.Language)
		if suffix == "" {
			suffix = fmt.Sprintf("sub%d", i+1)
		}
		sidecar := fmt.Sprintf("%s.%s.vtt", outputBaseNoExt, suffix)
		if _, err := os.Stat(sidecar); err == nil {
			continue
		}
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
		vttBytes, err := s.extractEmbeddedSubtitle(ctx, absVideo, sub.StreamIdx, "")
		cancel()
		if err != nil || len(vttBytes) == 0 {
			continue
		}
		tmp := sidecar + ".tmp"
		if err := os.WriteFile(tmp, vttBytes, 0o644); err == nil {
			_ = os.Rename(tmp, sidecar)
		}
	}
}

func (s *Server) runBackgroundConversion(origMediaPath string) {
	s.setConversionProgress(origMediaPath, ConversionProgress{Phase: "queued"})
	defer s.clearConversionProgress(origMediaPath)

	// Serializa conversões para não saturar a CPU do servidor.
	s.convertMu.Lock()
	defer s.convertMu.Unlock()

	colName, relInside, ok := validateMediaURI(origMediaPath)
	if !ok {
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = "Caminho de mídia inválido"
		})
		return
	}

	absOrig, err := s.mediaURLToAbsPath(origMediaPath)
	if err != nil {
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = err.Error()
		})
		return
	}

	origInfo, err := os.Stat(absOrig)
	if err != nil {
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = err.Error()
		})
		return
	}

	probeCtx, probeCancel := context.WithTimeout(context.Background(), 30*time.Second)
	origProbe, probeErr := probeMedia(probeCtx, absOrig)
	probeCancel()
	origCodec := ""
	origDur := 0.0
	if probeErr == nil {
		origCodec, origDur, _, _ = parseTracksFromProbe(origProbe)
	}

	dir := filepath.Dir(absOrig)
	baseName := strings.TrimSuffix(filepath.Base(absOrig), filepath.Ext(absOrig))
	finalAbs := filepath.Join(dir, baseName+".mp4")
	if finalAbs == absOrig {
		finalAbs = filepath.Join(dir, baseName+".h264.mp4")
	}
	tmpAbs := finalAbs + ".converting.mp4"
	_ = os.Remove(tmpAbs)

	log.Printf("[convert] iniciando conversão em background: %s", absOrig)

	// Preserva legendas de texto embutidas como .vtt ao lado do novo .mp4.
	s.setConversionProgress(origMediaPath, ConversionProgress{Phase: "subtitles"})
	s.extractTextSubtitlesToSidecar(absOrig, strings.TrimSuffix(finalAbs, filepath.Ext(finalAbs)))

	s.setConversionProgress(origMediaPath, ConversionProgress{Phase: "converting", Percent: 0})

	args := []string{
		"-nostdin", "-y", "-v", "error", "-nostats",
		"-progress", "pipe:1",
		"-i", absOrig,
		"-map", "0:v:0",
		"-map", "0:a?",
		"-sn",
	}
	if origCodec == "h264" {
		args = append(args, "-c:v", "copy")
	} else {
		args = append(args,
			"-c:v", "libx264",
			"-preset", "medium",
			"-crf", "22",
			"-pix_fmt", "yuv420p",
			"-vf", "scale='min(1920,iw)':-2",
		)
	}
	args = append(args,
		"-c:a", "aac",
		"-ac", "2",
		"-b:a", "192k",
		"-movflags", "+faststart",
		tmpAbs,
	)

	cmd := exec.Command("ffmpeg", args...)
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	stdout, pipeErr := cmd.StdoutPipe()
	if pipeErr != nil {
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = pipeErr.Error()
		})
		return
	}
	if err := cmd.Start(); err != nil {
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = err.Error()
		})
		return
	}

	scanner := bufio.NewScanner(stdout)
	var curOutTimeUS int64
	var curSpeed string
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		eq := strings.IndexByte(line, '=')
		if eq <= 0 {
			continue
		}
		k := strings.TrimSpace(line[:eq])
		v := strings.TrimSpace(line[eq+1:])
		switch k {
		case "out_time_us", "out_time_ms":
			if parsed, err := strconv.ParseInt(v, 10, 64); err == nil && parsed >= 0 {
				curOutTimeUS = parsed
			}
		case "speed":
			curSpeed = v
		case "progress":
			if v == "continue" || v == "end" {
				p := computeProgressFromValues(origDur, curOutTimeUS, curSpeed)
				if v == "end" {
					p.Percent = 99.9
					p.ETASeconds = 0
				}
				s.setConversionProgress(origMediaPath, p)
			}
		}
	}

	if err := cmd.Wait(); err != nil {
		_ = os.Remove(tmpAbs)
		msg := strings.TrimSpace(stderr.String())
		if msg == "" {
			msg = err.Error()
		}
		log.Printf("[convert] erro ao converter %s: %s", absOrig, msg)
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = msg
		})
		return
	}

	s.setConversionProgress(origMediaPath, ConversionProgress{Phase: "validating", Percent: 100})

	outInfo, err := os.Stat(tmpAbs)
	if err != nil || outInfo.Size() == 0 {
		_ = os.Remove(tmpAbs)
		log.Printf("[convert] arquivo gerado inválido/vazio para %s", absOrig)
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = "Arquivo convertido vazio ou inválido"
		})
		return
	}

	// Valida o arquivo convertido com ffprobe.
	valCtx, valCancel := context.WithTimeout(context.Background(), 30*time.Second)
	outProbe, valErr := probeMedia(valCtx, tmpAbs)
	valCancel()
	if valErr != nil {
		_ = os.Remove(tmpAbs)
		log.Printf("[convert] ffprobe falhou no arquivo convertido %s: %v", tmpAbs, valErr)
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = "Falha ao validar arquivo convertido"
		})
		return
	}
	outCodec, outDur, _, _ := parseTracksFromProbe(outProbe)
	if origDur > 0 && outDur > 0 && math.Abs(origDur-outDur) > 5.0 {
		_ = os.Remove(tmpAbs)
		log.Printf("[convert] duração divergente em %s (orig=%.1fs, out=%.1fs)", absOrig, origDur, outDur)
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = fmt.Sprintf("Duração divergente (original %.0fs, convertido %.0fs)", origDur, outDur)
		})
		return
	}

	// Move o arquivo original para a pasta de backup (fora das coleções).
	backupPath := s.computeBackupPath(colName, relInside)
	if err := moveFileCrossFS(absOrig, backupPath); err != nil {
		_ = os.Remove(tmpAbs)
		log.Printf("[convert] falha ao mover original para backup %s: %v", backupPath, err)
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = "Falha ao mover original para backup: " + err.Error()
		})
		return
	}

	// Promove o .converting.mp4 para o nome final.
	if err := os.Rename(tmpAbs, finalAbs); err != nil {
		// Tenta restaurar o original para não deixar o catálogo sem vídeo.
		_ = moveFileCrossFS(backupPath, absOrig)
		_ = os.Remove(tmpAbs)
		log.Printf("[convert] falha ao renomear %s -> %s: %v", tmpAbs, finalAbs, err)
		s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
			it.ConversionStatus = "failed"
			it.ConversionError = "Falha ao finalizar arquivo convertido: " + err.Error()
		})
		return
	}

	s.cfgMu.RLock()
	colRoot := s.collections[colName]
	s.cfgMu.RUnlock()
	newRel, err := filepath.Rel(colRoot, finalAbs)
	newMediaURL := origMediaPath
	if err == nil {
		newMediaURL = encodeMediaURL(colName, newRel)
	}

	s.updateCatalogItem(origMediaPath, func(it *VideoItem) {
		it.Path = newMediaURL
		it.ID = computeMediaID(newMediaURL)
		it.VideoCodec = outCodec
		it.Incompatible = false
		it.ConversionStatus = "done"
		it.ConversionError = ""
		it.BackupPath = backupPath
		it.BackupSize = origInfo.Size()
	})
	log.Printf("[convert] concluído com sucesso: %s -> %s (backup em %s)", absOrig, finalAbs, backupPath)
}

type AdminMediaPathPayload struct {
	Path string `json:"path"`
}

func (s *Server) handleAdminMediaConvert(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}
	if _, ok := s.requireAdmin(w, r); !ok {
		return
	}

	var req AdminMediaPathPayload
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}
	mediaPath := strings.TrimSpace(req.Path)
	if mediaPath == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Caminho do vídeo obrigatório"})
		return
	}

	var alreadyRunning bool
	found := s.updateCatalogItem(mediaPath, func(it *VideoItem) {
		if it.ConversionStatus == "running" {
			alreadyRunning = true
			return
		}
		it.ConversionStatus = "running"
		it.ConversionError = ""
	})
	if !found {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "Vídeo não encontrado no catálogo"})
		return
	}
	if alreadyRunning {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "Conversão já está em andamento para este vídeo"})
		return
	}

	go s.runBackgroundConversion(mediaPath)
	writeJSON(w, http.StatusAccepted, map[string]string{
		"ok":     "true",
		"status": "running",
	})
}

func (s *Server) handleAdminMediaProgress(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}
	if _, ok := s.requireAdmin(w, r); !ok {
		return
	}

	s.convertProgMu.RLock()
	out := make(map[string]ConversionProgress, len(s.convertProgress))
	for k, v := range s.convertProgress {
		out[k] = v
	}
	s.convertProgMu.RUnlock()

	writeJSON(w, http.StatusOK, map[string]any{
		"progress": out,
	})
}

func (s *Server) handleAdminMediaBackupDelete(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodDelete && r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "Método não permitido"})
		return
	}
	if _, ok := s.requireAdmin(w, r); !ok {
		return
	}

	var req AdminMediaPathPayload
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}
	mediaPath := strings.TrimSpace(req.Path)
	if mediaPath == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Caminho do vídeo obrigatório"})
		return
	}

	backupPath := ""
	found := false
	s.catalogMu.RLock()
	for _, items := range s.catalog.Collections {
		for _, it := range items {
			if it.Path == mediaPath {
				backupPath = it.BackupPath
				found = true
				break
			}
		}
		if found {
			break
		}
	}
	s.catalogMu.RUnlock()

	if !found {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "Vídeo não encontrado no catálogo"})
		return
	}
	if backupPath == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "Este vídeo não possui backup original"})
		return
	}

	absRoot, err1 := filepath.Abs(s.backupsRootDir())
	absBackup, err2 := filepath.Abs(backupPath)
	if err1 != nil || err2 != nil {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Caminho de backup inválido"})
		return
	}
	prefix := absRoot
	if !strings.HasSuffix(prefix, string(filepath.Separator)) {
		prefix += string(filepath.Separator)
	}
	if !strings.HasPrefix(absBackup, prefix) {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "Caminho de backup fora da pasta permitida"})
		return
	}

	if err := os.Remove(absBackup); err != nil && !errors.Is(err, os.ErrNotExist) {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Falha ao apagar original: " + err.Error()})
		return
	}

	s.updateCatalogItem(mediaPath, func(it *VideoItem) {
		it.BackupPath = ""
		it.BackupSize = 0
		it.ConversionStatus = ""
		it.ConversionError = ""
	})

	writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
}
