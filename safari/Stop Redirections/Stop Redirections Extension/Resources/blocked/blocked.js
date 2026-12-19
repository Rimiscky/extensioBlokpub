let target = null;
chrome.runtime.sendMessage({ type: 'getBlockedInfo' }).then((r) => {
  target = r && r.url;
  document.getElementById('url').textContent = target || 'adresse inconnue';
  document.getElementById('go').disabled = !target;
});
document.getElementById('back').onclick = () => {
  if (history.length > 1) history.back(); else window.close();
};
document.getElementById('go').onclick = async () => {
  if (!target) return;
  await chrome.runtime.sendMessage({ type: 'allowOnceAndGo', url: target });
  location.replace(target);
};
