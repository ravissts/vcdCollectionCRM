// Check the whole insertion before the browser can truncate a paste at maxLength.
export function guardMobileInput(event, message) {
  const field = event.currentTarget;
  const text = event.clipboardData?.getData("text") ?? event.data;
  if (!text) return;
  const retained = field.value.length - (field.selectionEnd - field.selectionStart);
  if (/^[0-9]+$/.test(text) && retained + text.length <= 11) return;
  event.preventDefault();
  field.setCustomValidity(message);
  field.reportValidity();
  field.setCustomValidity("");
}
