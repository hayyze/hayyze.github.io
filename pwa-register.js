// Keep the standalone drawing workspace available offline as well.
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch((error) => {
            console.warn('تعذر تسجيل Service Worker:', error);
        });
    });
}
