import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const inputSchema = z.object({
  imageBase64: z.string().min(20).max(20_000_000),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  prompt: z.string().trim().min(3).max(1500),
});

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

export const editImageWithAi = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data }) => {
    const { editImage, GatewayError, PaymentRequiredError, RateLimitError } =
      await import("@lovable.dev/ai-gateway");

    try {
      const response = await editImage({
        model: "openai/gpt-image-2.5-sunburst",
        image: base64ToBlob(data.imageBase64, data.mimeType),
        prompt: `${data.prompt}\n\nEdita la imagen proporcionada sin recortarla ni cambiar su encuadre. Conserva las dimensiones, la composición y todos los elementos que no se mencionaron en la solicitud.`,
        n: 1,
        size: "auto",
        quality: "high",
        output_format: "png",
      });

      const image = response.data?.[0];
      if (!image?.b64_json) throw new Error("EMPTY_AI_IMAGE");

      return {
        imageBase64: image.b64_json,
        mimeType: `image/${response.output_format ?? "png"}`,
        revisedPrompt: image.revised_prompt ?? "",
      };
    } catch (error) {
      if (error instanceof PaymentRequiredError) {
        throw new Error(
          "No hay créditos de IA disponibles. Recarga créditos en Workspace settings → Plans & credit usage e inténtalo de nuevo.",
        );
      }
      if (error instanceof RateLimitError) {
        throw new Error(
          "Se alcanzó el límite de uso de IA. Espera unos minutos e inténtalo de nuevo.",
        );
      }
      if (error instanceof GatewayError) {
        console.error("AI image edit failed", { code: error.code, ids: error.ids });
        throw new Error(
          "La IA no pudo editar esta imagen. Revisa la descripción e inténtalo de nuevo.",
        );
      }
      if (error instanceof Error && error.message === "EMPTY_AI_IMAGE") {
        throw new Error("La IA no devolvió una imagen. Inténtalo de nuevo.");
      }
      throw new Error("No se pudo completar la edición. Inténtalo de nuevo.");
    }
  });
