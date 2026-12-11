/* Synchronous, before first paint: one preference shared across all pages. */
(()=>{let theme='dark';try{const saved=localStorage.getItem('trident-theme');if(saved==='light'||saved==='dark')theme=saved;}catch{}document.documentElement.dataset.theme=theme;})();
