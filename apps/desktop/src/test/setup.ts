import "@testing-library/jest-dom/vitest";

// jsdom không có scrollIntoView (test chạy môi trường node thì không có Element)
if (typeof Element !== "undefined") Element.prototype.scrollIntoView ??= () => {};
