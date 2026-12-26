const input = document.getElementById("address");
const note = document.getElementById("note");
chrome.storage.sync.get({ address: "http://localhost:3000" }).then(({ address }) => { input.value = address; });
input.addEventListener("change", async () => {
  if (!/^https?:\/\/[^\s/]+/.test(input.value)) return void (note.textContent = "Type an address that starts with http:// or https://");
  await chrome.storage.sync.set({ address: input.value.trim() });
  note.textContent = "Saved.";
});
