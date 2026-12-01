// Gera public/css/site.css (rodar após mudar classes no HTML):
//   npx tailwindcss@3.4.17 -c tailwind.config.js -i src/tailwind.css -o public/css/site.css --minify
module.exports = {
  content: ["./public/**/*.html"],
  theme: { extend: {
    colors: { paper: "#F8F7F4", sand: "#EFECE6", forest: "#16302B", terra: "#C86D51", terrad: "#B35C41", ink: "#1C2523", muted: "#52605D" },
    fontFamily: { serif: ["Fraunces", "Lora", "Georgia", "serif"], sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"] }
  } }
};
