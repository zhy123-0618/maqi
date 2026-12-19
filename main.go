// 码齐桌面入口。HTML 打入可执行文件，网络仅监听本机回环地址。
// 名单和核对记录保存在浏览器中。此入口不接受、写入或转发任何业务数据。
package main

import (
	"context"
	_ "embed"
	"flag"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"sync/atomic"
	"time"
)

//go:embed index.html
var content []byte

const addr = "127.0.0.1:18761"
const url = "http://" + addr + "/"
const health = "maqi-local-v1"

var lastSeen atomic.Int64

func touch() { lastSeen.Store(time.Now().Unix()) }

func serve(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")
	if r.Host != addr || (r.Method != http.MethodGet && r.Method != http.MethodHead) || r.URL.RawQuery != "" {
		http.Error(w, "This app is available locally only.", http.StatusForbidden)
		return
	}
	switch r.URL.Path {
	case "/":
		touch()
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write(content)
	case "/alive":
		touch()
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = io.WriteString(w, health)
	default:
		http.NotFound(w, r)
	}
}
func openApp() error {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("/usr/bin/open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	return cmd.Run()
}
func sameApp() bool {
	c := http.Client{Timeout: 2 * time.Second, Transport: &http.Transport{Proxy: nil}, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	r, err := c.Get(url + "alive")
	if err != nil {
		return false
	}
	defer r.Body.Close()
	b, err := io.ReadAll(io.LimitReader(r.Body, 32))
	return err == nil && r.StatusCode == 200 && string(b) == health
}
func main() {
	manual := flag.Bool("no-open", false, "只启动本地程序，不自动打开浏览器")
	flag.Parse()
	ln, err := net.Listen("tcp4", addr)
	if err != nil {
		if sameApp() {
			fmt.Println("码齐已在运行，入口为", url)
			if !*manual {
				_ = openApp()
			}
			return
		}
		fmt.Fprintln(os.Stderr, "无法启动本机入口。请直接双击同目录下的 index.html 离线使用。")
		os.Exit(1)
	}
	touch()
	srv := &http.Server{Handler: http.HandlerFunc(serve), ReadHeaderTimeout: 5 * time.Second, WriteTimeout: 10 * time.Second, IdleTimeout: 30 * time.Second}
	fmt.Println("码齐 v1.0.0   班服收码助手")
	fmt.Println("请在本机浏览器打开", url)
	fmt.Println("本窗口可最小化。关闭页面约 3 分钟后自动退出，也可按 Ctrl+C 结束。")
	go func() {
		if !*manual {
			if err := openApp(); err != nil {
				fmt.Println("请手动打开上方地址。")
			}
		}
		ticker := time.NewTicker(8 * time.Second)
		defer ticker.Stop()
		for now := range ticker.C {
			if now.Unix()-lastSeen.Load() > 180 {
				ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
				_ = srv.Shutdown(ctx)
				cancel()
				return
			}
		}
	}()
	if err = srv.Serve(ln); err != nil && err != http.ErrServerClosed {
		fmt.Fprintln(os.Stderr, "程序已退出。可用 index.html 离线打开。")
		os.Exit(1)
	}
}
