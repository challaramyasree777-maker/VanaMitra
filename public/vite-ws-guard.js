window.addEventListener(
  'error',
  function (e) {
    if (e.filename && e.filename.includes('@vite/client') && e.message && e.message.includes('WebSocket')) {
      e.preventDefault();
      e.stopPropagation();
    }
  },
  true
);

