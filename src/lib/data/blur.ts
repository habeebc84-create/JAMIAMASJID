/** Tiny blurred previews of the photos in public/media, shown while the real image loads.
 *  Generated from the files themselves (12 px wide WebP); regenerate if a photo changes. */
export const BLUR: Record<string, string> = {
  "/media/doorway-interior.jpg": "data:image/webp;base64,UklGRmAAAABXRUJQVlA4IFQAAAAQAgCdASoMAAkAAoBCJYwCdAYvDaxuDIfAAP6VB29tn8hUP1T8j1jdc8Pi3e/6EZ+39fhHrGoav8oSX79f6FceyKDfa2s7P274IqEIPZBmq3MUAAA=",
  "/media/entrance-front.jpg": "data:image/webp;base64,UklGRl4AAABXRUJQVlA4IFIAAADQAQCdASoMAAkAAoBCJYwCdADbUriIAAD+inC8h1xJ3G2lIRrBlhdrfsAA0FiBufRIwQfOMBdFvgl6Dn71MPKvmqtRfaFBN4YAlRhrFWV2gAAA",
  "/media/exterior-day.jpg": "data:image/webp;base64,UklGRlIAAABXRUJQVlA4IEYAAADwAQCdASoMAAcAAoBCJQBOgCFqykRbvgAA/tYmHV9FvbbIenN4xZI+HTeCBoUgYKjMU9Ib5BPpJtdYkVH6VMoRHMzYAAAA",
  "/media/gate-night.jpg": "data:image/webp;base64,UklGRlAAAABXRUJQVlA4IEQAAADwAQCdASoMAAkAAoBCJZQC7AEfUfpU3PgA/vuPkq3T05yvFDJh7VFjq2nyu3AOJ0dFIb4zc+9o0hVMJBYq2qpBxyQAAA==",
};

export const blurFor = (src: string | null | undefined) => (src ? BLUR[src] : undefined);
