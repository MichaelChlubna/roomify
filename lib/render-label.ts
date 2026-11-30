import { useEffect, useState } from "react";

const loadImage = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load ${src}`));
        img.src = src;
    });

// Draws the image with a label in its bottom-right corner (the "after" side of the comparison slider) and returns it as a PNG blob.
// The label is part of the pixels, so it stays on downloads and in the before/after slider.
export const drawLabeledImage = async (src: string, label: string) => {
    const img = await loadImage(src);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not supported");
    ctx.drawImage(img, 0, 0);

    const fontSize = Math.max(14, Math.round(Math.min(canvas.width, canvas.height * 1.5) * 0.026));
    const padX = Math.round(fontSize * 0.75);
    const padY = Math.round(fontSize * 0.45);
    const margin = Math.round(fontSize * 0.9);

    ctx.font = `600 ${fontSize}px "Inter Variable", Inter, system-ui, sans-serif`;
    ctx.textBaseline = "middle";
    const textWidth = Math.ceil(ctx.measureText(label).width);
    const boxWidth = Math.min(textWidth + padX * 2, canvas.width - margin * 2);
    const boxHeight = fontSize + padY * 2;
    const x = canvas.width - margin - boxWidth;
    const y = canvas.height - margin - boxHeight;

    ctx.fillStyle = "rgba(23, 25, 28, 0.72)";
    ctx.beginPath();
    ctx.roundRect(x, y, boxWidth, boxHeight, boxHeight / 2);
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, x + padX, y + boxHeight / 2, boxWidth - padX * 2);

    return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Failed to export image"))), "image/png"),
    );
};

// Returns an object URL of `src` with the label drawn in, or `src` itself when there is no label.
export const useLabeledImage = (src: string | null, label: string | null | undefined) => {
    const [labeled, setLabeled] = useState<{ key: string; url: string } | null>(null);
    const text = label?.trim();
    const key = src && text ? `${src}\n${text}` : null;

    useEffect(() => {
        if (!src || !text || !key) return;

        let url: string | null = null;
        let cancelled = false;

        drawLabeledImage(src, text)
            .then((blob) => {
                if (cancelled) return;
                url = URL.createObjectURL(blob);
                setLabeled({ key, url });
            })
            .catch((error) => console.error("Labeling the render failed: ", error));

        return () => {
            cancelled = true;
            if (url) URL.revokeObjectURL(url);
        };
    }, [key]);

    if (!src || !key) return src;
    // While the labeled copy is drawn, keep showing the plain image.
    return labeled?.key === key ? labeled.url : src;
};
