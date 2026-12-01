// Gera public/css/site.css (rodar após mudar classes no HTML):
//   npx tailwindcss@3.4.17 -c tailwind.config.js -i src/tailwind.css -o public/css/site.css --minify
module.exports = {
  content: ["./public/**/*.html"],
  theme: { extend: {
    colors: { paper: "#F3F4F2", sand: "#E6E9E7", forest: "#13261F", terra: "#2E6B57", terrad: "#B35C41", ink: "#111816", muted: "#4A5753", accentl: "#8FBFA8", cta: "#C86D51" },
    fontFamily: { serif: ["Archivo", "system-ui", "sans-serif"], sans: ["Inter", "system-ui", "sans-serif"] }
  } }
};
