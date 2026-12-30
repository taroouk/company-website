const longestSide = 1600;

/**
 * A phone photo is often larger than the server accepts, and larger than any
 * screen needs, so it is shrunk before it is sent.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, longestSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d")!;
  // JPEG has no transparency; without this it turns black.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob>((done, failed) =>
    canvas.toBlob(
      (result) => (result ? done(result) : failed(new Error("No image"))),
      "image/jpeg",
      0.85,
    ),
  );
  return new File([blob], "photo.jpg", { type: blob.type });
}
