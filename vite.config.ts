export default {
  base:'./',
  // The sampling dialog uses createPortal. Prebundle the portal entry
  // with React's client entry to avoid a reload on the first interaction.
  optimizeDeps:{include:['react-dom','react-dom/client']},
  worker:{format:'es' as const},
}
