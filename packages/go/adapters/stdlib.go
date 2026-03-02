package adapters

import (
	"log"
	"net/http"

	"github.com/dehallucinate/dehallucinate-go/core"
)

// Recovery404Handler returns an http.Handler that recovers 404s.
// It wraps an upstream handler and intercepts 404 responses.
//
//	mux := http.NewServeMux()
//	mux.Handle("/", Recovery404Handler(sitemap, config, llmClient, mux))
func Recovery404Handler(
	sitemap []core.SitemapEntry,
	config core.Config,
	llmClient core.LLMCaller,
	upstream http.Handler,
) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rec := &responseRecorder{ResponseWriter: w, statusCode: http.StatusOK}
		upstream.ServeHTTP(rec, r)

		if rec.statusCode != http.StatusNotFound {
			return
		}

		action, err := core.HandleRecovery(r.Context(), r.URL.Path, sitemap, config, llmClient, nil)
		if err != nil {
			log.Printf("[dehallucinate] recovery error: %v", err)
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte("<html><body><h1>Page not found</h1></body></html>"))
			return
		}

		switch action.Type {
		case "redirect":
			http.Redirect(w, r, action.URL, action.Status)
		default:
			w.Header().Set("X-Recovery-Reason", action.Reasoning)
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte("<html><body><h1>Page not found</h1></body></html>"))
		}
	})
}

// Recovery404Fallback returns a simple handler for use as a catch-all.
// Mount this after all your real routes.
func Recovery404Fallback(
	sitemap []core.SitemapEntry,
	config core.Config,
	llmClient core.LLMCaller,
	onRecovery core.OnRecovery,
) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		action, err := core.HandleRecovery(r.Context(), r.URL.Path, sitemap, config, llmClient, onRecovery)
		if err != nil {
			log.Printf("[dehallucinate] recovery error: %v", err)
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte("<html><body><h1>Page not found</h1></body></html>"))
			return
		}

		switch action.Type {
		case "redirect":
			http.Redirect(w, r, action.URL, action.Status)
		default:
			w.Header().Set("X-Recovery-Reason", action.Reasoning)
			w.WriteHeader(http.StatusNotFound)
			w.Write([]byte("<html><body><h1>Page not found</h1></body></html>"))
		}
	}
}

type responseRecorder struct {
	http.ResponseWriter
	statusCode int
	written    bool
}

func (r *responseRecorder) WriteHeader(code int) {
	r.statusCode = code
	if code != http.StatusNotFound {
		r.ResponseWriter.WriteHeader(code)
		r.written = true
	}
}

func (r *responseRecorder) Write(b []byte) (int, error) {
	if !r.written && r.statusCode == http.StatusNotFound {
		return len(b), nil // swallow 404 body
	}
	return r.ResponseWriter.Write(b)
}
