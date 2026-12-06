module.exports = {
  darkMode: "class",
  // Touch screens keep :hover stuck on the last thing tapped, so only apply it where there's a real pointer
  future: { hoverOnlyWhenSupported: true },
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: { extend: { fontFamily: { sans: ["Outfit", "sans-serif"] } } },
  plugins: [],
};
