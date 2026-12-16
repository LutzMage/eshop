// Jest stand-in for src/shared/productImages.ts, which needs Vite's `import.meta.glob`.
// No product has a photo here; Hoop.test mocks this module to give one a picture.
module.exports = { productPicture: () => undefined };
