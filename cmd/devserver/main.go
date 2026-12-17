// Command devserver runs the Go API Handler as a standalone local HTTP server
// for development on machines where `vercel dev` cannot run the Go function.
// In production, Vercel invokes api/index.go directly instead.
package main

import (
	"bufio"
	"log"
	"net/http"
	"os"
	"strings"

	apihandler "osn-lms/api"
)

// loadLocalEnv loads KEY=VALUE lines from a dotenv file without overriding
// variables that are already set in the process environment.
func loadLocalEnv(path string) {
	file, err := os.Open(path)
	if err != nil {
		return
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimSpace(strings.TrimPrefix(line, "export "))
		key, value, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		if key == "" {
			continue
		}
		if _, exists := os.LookupEnv(key); exists {
			continue
		}
		value = strings.TrimSpace(value)
		if len(value) >= 2 {
			first, last := value[0], value[len(value)-1]
			if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
				value = value[1 : len(value)-1]
			}
		}
		_ = os.Setenv(key, value)
	}
}

func main() {
	loadLocalEnv(".env.local")
	loadLocalEnv(".env")

	port := strings.TrimSpace(os.Getenv("API_PORT"))
	if port == "" {
		port = "8080"
	}
	addr := "127.0.0.1:" + port
	log.Printf("OSN LMS Go API dev server listening on http://%s", addr)
	if err := http.ListenAndServe(addr, http.HandlerFunc(apihandler.Handler)); err != nil {
		log.Fatal(err)
	}
}
