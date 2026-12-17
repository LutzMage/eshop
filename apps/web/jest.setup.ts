import '@testing-library/jest-dom';

// jsdom has <dialog> and its `open` attribute, but not the methods: open it, close it and fire `close` like a browser.
HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
  if (!this.open) return;
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};
