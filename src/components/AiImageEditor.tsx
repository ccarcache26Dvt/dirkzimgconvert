import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, ImagePlus, Loader2, Sparkles, Trash2, Upload, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { editImageWithAi } from "@/lib/editImage.functions";

const MAX_FILE_SIZE = 12 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"];

type SourceImage = {
  name: string;
  url: string;
  base64: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
};

type EditedImage = {
  url: string;
  base64: string;
  mimeType: string;
};

function readFile(file: File): Promise<SourceImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("No se pudo leer la imagen"));
        return;
      }
      const base64 = result.split(",")[1];
      if (!base64) {
        reject(new Error("La imagen está vacía"));
        return;
      }
      resolve({
        name: file.name,
        url: URL.createObjectURL(file),
        base64,
        mimeType: file.type as SourceImage["mimeType"],
      });
    };
    reader.onerror = () => reject(new Error("No se pudo leer la imagen"));
    reader.readAsDataURL(file);
  });
}

export function AiImageEditor() {
  const inputRef = useRef<HTMLInputElement>(null);
  const originalUrlRef = useRef<string | null>(null);
  const editImage = useServerFn(editImageWithAi);
  const [source, setSource] = useState<SourceImage | null>(null);
  const [result, setResult] = useState<EditedImage | null>(null);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState("");

  useEffect(
    () => () => {
      if (originalUrlRef.current) URL.revokeObjectURL(originalUrlRef.current);
    },
    [],
  );

  const loadFile = async (file: File) => {
    setError("");
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error("Usa una imagen JPG, PNG o WebP");
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      toast.error("La imagen no puede superar 12 MB");
      return;
    }

    try {
      const next = await readFile(file);
      if (originalUrlRef.current) URL.revokeObjectURL(originalUrlRef.current);
      originalUrlRef.current = next.url;
      setSource(next);
      setResult(null);
      setPrompt("");
      toast.success("Imagen cargada. Describe el cambio que quieres hacer.");
    } catch (loadError) {
      toast.error(loadError instanceof Error ? loadError.message : "No se pudo cargar la imagen");
    }
  };

  const applyEdit = async () => {
    const instruction = prompt.trim();
    if (!source || !instruction || busy) return;

    setBusy(true);
    setError("");
    try {
      const response = await editImage({
        data: {
          imageBase64: result?.base64 ?? source.base64,
          mimeType: (result?.mimeType ?? source.mimeType) as SourceImage["mimeType"],
          prompt: instruction,
        },
      });
      const mimeType = response.mimeType;
      setResult({
        base64: response.imageBase64,
        mimeType,
        url: `data:${mimeType};base64,${response.imageBase64}`,
      });
      setPrompt("");
      toast.success("Cambios aplicados. Puedes seguir editando o descargar el resultado.");
    } catch (editError) {
      const message =
        editError instanceof Error ? editError.message : "No se pudo editar la imagen";
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const clear = () => {
    if (originalUrlRef.current) URL.revokeObjectURL(originalUrlRef.current);
    originalUrlRef.current = null;
    setSource(null);
    setResult(null);
    setPrompt("");
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  };

  const download = () => {
    if (!result || !source) return;
    const extension = result.mimeType.split("/")[1] ?? "png";
    const link = document.createElement("a");
    link.href = result.url;
    link.download = `${source.name.replace(/\.[^.]+$/, "")}_editada.${extension}`;
    link.click();
  };

  const suggestions = ["Quitar el fondo", "Mejorar la iluminación", "Convertir en acuarela"];

  return (
    <section
      className="rounded-3xl border border-border bg-card p-6 md:p-8"
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      <div className="mb-6">
        <div className="flex items-center gap-2">
          <WandSparkles className="h-5 w-5 text-primary" />
          <h2 className="text-xl font-bold text-foreground">Editar imagen con IA</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Arrastra una imagen, describe los cambios y descarga el resultado.
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void loadFile(file);
          event.target.value = "";
        }}
      />

      <div
        role="button"
        tabIndex={0}
        aria-label="Subir imagen para editar con IA"
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={(event) => {
          if ((event.key === "Enter" || event.key === " ") && !busy) inputRef.current?.click();
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!busy) setDragOver(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          if (busy) return;
          const files = Array.from(event.dataTransfer.files);
          if (files.length > 1) toast.info("Se editará la primera imagen de la selección");
          const file = files[0];
          if (file) void loadFile(file);
        }}
        className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          dragOver ? "border-primary bg-primary/10" : "border-border bg-background/40"
        } ${busy ? "cursor-not-allowed opacity-60" : ""}`}
      >
        <ImagePlus className="mx-auto h-9 w-9 text-primary" />
        <p className="mt-3 font-medium text-foreground">
          {dragOver ? "Suelta la imagen aquí" : "Arrastra y suelta una imagen aquí"}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">JPG, PNG o WebP · máximo 12 MB</p>
        <Button type="button" variant="secondary" className="mt-4 gap-2" disabled={busy}>
          <Upload className="h-4 w-4" /> Seleccionar imagen
        </Button>
      </div>

      {source && (
        <>
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Original · {source.name}
              </p>
              <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-2xl border border-border bg-background">
                <img
                  src={source.url}
                  alt="Imagen original"
                  className="max-h-[32rem] w-full object-contain"
                />
              </div>
            </div>
            <div>
              <div className="mb-2 flex min-h-5 items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Resultado
                </p>
                {result && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={download}
                    className="gap-2"
                  >
                    <Download className="h-4 w-4" /> Descargar
                  </Button>
                )}
              </div>
              <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-2xl border border-primary/40 bg-background">
                {busy ? (
                  <div className="flex flex-col items-center gap-3 px-6 text-center text-sm text-muted-foreground">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    La IA está aplicando tus cambios…
                  </div>
                ) : result ? (
                  <img
                    src={result.url}
                    alt="Imagen editada con IA"
                    className="max-h-[32rem] w-full object-contain"
                  />
                ) : (
                  <p className="px-6 text-center text-sm text-muted-foreground">
                    Aquí aparecerá la imagen editada
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-border bg-background/50 p-4">
            <label htmlFor="ai-edit-prompt" className="text-sm font-semibold text-foreground">
              ¿Qué quieres cambiar?
            </label>
            <Textarea
              id="ai-edit-prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Ej.: cambia el fondo por una playa al atardecer y mantén a la persona sin cambios"
              className="mt-2 min-h-24 resize-y"
              maxLength={1500}
              disabled={busy}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {suggestions.map((suggestion) => (
                <Button
                  key={suggestion}
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setPrompt(suggestion)}
                >
                  {suggestion}
                </Button>
              ))}
            </div>
            {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
            <div className="mt-4 flex flex-wrap gap-3">
              <Button
                type="button"
                onClick={() => void applyEdit()}
                disabled={busy || !prompt.trim()}
                className="gap-2"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {busy ? "Editando…" : result ? "Aplicar otro cambio" : "Aplicar cambios"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={clear}
                disabled={busy}
                className="gap-2"
              >
                <Trash2 className="h-4 w-4" /> Nueva imagen
              </Button>
            </div>
            {result && (
              <p className="mt-3 text-xs text-muted-foreground">
                El siguiente cambio se aplicará sobre el resultado actual.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
