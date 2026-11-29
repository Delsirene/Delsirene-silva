// Provedores de VÍDEO. Veo (Google) via Vertex AI em modo express: só precisa de uma chave de API
// do Google Cloud (sem projeto/conta de serviço). Formato conferido no SDK oficial @google/genai 3.6:
//   POST https://aiplatform.googleapis.com/v1beta1/publishers/google/models/{model}:predictLongRunning
//   POST https://aiplatform.googleapis.com/v1beta1/{model}:fetchPredictOperation  { operationName }
//   resposta pronta: response.videos[].bytesBase64Encoded
import { httpJson, ProviderError, sleep, mimeOf } from './base.js';

const VERTEX = 'https://aiplatform.googleapis.com/v1beta1';

export const veo = {
  id: 'veo',
  keyFrom: 'vertex',
  label: 'Google Veo (Vertex AI)',
  models: [
    { id: 'veo-3.1-fast-generate-001', label: 'Veo 3.1 Fast — rápido e econômico' },
    { id: 'veo-3.1-generate-001', label: 'Veo 3.1 — qualidade máxima' },
    { id: 'veo-3.1-fast-generate-preview', label: 'Veo 3.1 Fast (preview)' },
    { id: 'veo-3.1-generate-preview', label: 'Veo 3.1 (preview)' },
    { id: 'veo-3.0-fast-generate-001', label: 'Veo 3 Fast' },
    { id: 'veo-3.0-generate-001', label: 'Veo 3' },
  ],
  durations: [4, 6, 8],
  resolutions: ['720p', '1080p'],
  aspects: ['9:16', '16:9'],

  async run({ key, model, prompt, negativePrompt, image, aspect, duration, resolution, audio, seed, signal }) {
    if (!key) throw new ProviderError('Chave do Google Cloud (Vertex AI) não configurada (Ajustes → Chaves de API).');
    const headers = { 'content-type': 'application/json', 'x-goog-api-key': key };
    const body = {
      instances: [{ prompt, ...(image ? { image: { bytesBase64Encoded: image.toString('base64'), mimeType: mimeOf(image) } } : {}) }],
      parameters: {
        aspectRatio: aspect, durationSeconds: Number(duration), resolution, sampleCount: 1,
        personGeneration: 'allow_adult', generateAudio: !!audio,
        ...(negativePrompt ? { negativePrompt } : {}), ...(Number.isInteger(seed) ? { seed } : {}),
      },
    };
    const modelPath = `publishers/google/models/${model}`;
    const op = await httpJson(`${VERTEX}/${modelPath}:predictLongRunning`, { method: 'POST', headers, body: JSON.stringify(body), signal }, 'Google Veo');
    if (!op.name) throw new ProviderError('Veo não retornou a operação.', { retryable: true });
    const resource = op.name.split('/operations/')[0];
    const t0 = Date.now();
    for (;;) {
      await sleep(8000, signal);
      const r = await httpJson(`${VERTEX}/${resource}:fetchPredictOperation`, { method: 'POST', headers, body: JSON.stringify({ operationName: op.name }), signal }, 'Google Veo');
      if (r.error) throw new ProviderError(`Veo: ${r.error.message || JSON.stringify(r.error)}`, { retryable: r.error.code === 8 || r.error.code === 14 });
      if (r.done) {
        const v = r.response?.videos?.[0];
        if (v?.bytesBase64Encoded) return { video: Buffer.from(v.bytesBase64Encoded, 'base64'), meta: { operation: op.name } };
        const reasons = r.response?.raiMediaFilteredReasons?.join(' ') || '';
        throw new ProviderError(`Veo não entregou o vídeo${reasons ? ` (filtro do provedor: ${reasons})` : ''}. Tente reformular o movimento ou a fala.`);
      }
      if (Date.now() - t0 > 10 * 60_000) throw new ProviderError('Veo: tempo esgotado aguardando o vídeo.', { retryable: true });
    }
  },
};

// Simulador: devolve um clipe pastel de 2 s (sem IA, sem custo) para testar fila, galeria e ZIP.
const MOCK_MP4 = 'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAARTbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAA310cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAJAAAAEAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAIAAABAAAAAAL1bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAwAAAAYABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAACoG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAmBzdGJsAAAAwHN0c2QAAAAAAAAAAQAAALBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAJABAABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANmF2Y0MBZAAL/+EAGWdkAAus2UJCGwEQAAADABAAAAMBgPFCmWABAAZo6+CUsiz9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAFuAAABbgAAAAGHN0dHMAAAAAAAAAAQAAABgAAAQAAAAAFHN0c3MAAAAAAAAAAQAAAAEAAADIY3R0cwAAAAAAAAAXAAAAAQAACAAAAAABAAAUAAAAAAEAAAgAAAAAAQAAAAAAAAABAAAEAAAAAAEAABQAAAAAAQAACAAAAAABAAAAAAAAAAEAAAQAAAAAAQAAFAAAAAABAAAIAAAAAAEAAAAAAAAAAQAABAAAAAABAAAUAAAAAAEAAAgAAAAAAQAAAAAAAAABAAAEAAAAAAEAABQAAAAAAQAACAAAAAABAAAAAAAAAAEAAAQAAAAAAQAAEAAAAAACAAAEAAAAABxzdHNjAAAAAAAAAAEAAAABAAAAGAAAAAEAAAB0c3RzegAAAAAAAAAAAAAAGAAAAugAAAAuAAAADAAAAAwAAAAMAAAANQAAAA4AAABNAAAADAAAADUAAAAOAAAATQAAAAwAAAA1AAAADgAAAAwAAAAMAAAANQAAAA4AAABNAAAADAAAADUAAAAOAAAADAAAABRzdGNvAAAAAAAAAAEAAASDAAAAYnVkdGEAAABabWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAtaWxzdAAAACWpdG9vAAAAHWRhdGEAAAABAAAAAExhdmY2MC4xNi4xMDAAAAAIZnJlZQAABcBtZGF0AAACrgYF//+q3EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE2NCByMzEwOCAzMWUxOWY5IC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlsZWZ0IDIwMDMtMjAyMyAtIGh0dHA6Ly93d3cudmlkZW9sYW4ub3JnL3gyNjQuaHRtbCAtIG9wdGlvbnM6IGNhYmFjPTEgcmVmPTMgZGVibG9jaz0xOjA6MCBhbmFseXNlPTB4MzoweDExMyBtZT1oZXggc3VibWU9NyBwc3k9MSBwc3lfcmQ9MS4wMDowLjAwIG1peGVkX3JlZj0xIG1lX3JhbmdlPTE2IGNocm9tYV9tZT0xIHRyZWxsaXM9MSA4eDhkY3Q9MSBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0tMiB0aHJlYWRzPTYgbG9va2FoZWFkX3RocmVhZHM9MSBzbGljZWRfdGhyZWFkcz0wIG5yPTAgZGVjaW1hdGU9MSBpbnRlcmxhY2VkPTAgYmx1cmF5X2NvbXBhdD0wIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0zIGJfcHlyYW1pZD0yIGJfYWRhcHQ9MSBiX2JpYXM9MCBkaXJlY3Q9MSB3ZWlnaHRiPTEgb3Blbl9nb3A9MCB3ZWlnaHRwPTIga2V5aW50PTI1MCBrZXlpbnRfbWluPTEyIHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NDAgcmM9Y3JmIG1idHJlZT0xIGNyZj0zNS4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAAAMmWIhAAR//6nL+BTCi6zl9MfKzeq/2EYuJIGC70ckIR7Vpdbmo+iggAYgH8woPBY8wfdAAAAKkGaJGxBD2qGpviwzQaUhY7nuYrPAFABXMq1sxzPgABhAEBJPDDjHAAbUAAAAAhBnkJ4hv8BFwAAAAgBnmF0Qz8BLwAAAAgBnmNqQz8BLwAAADFBmmhJqEFomUwIIf9fYrN8g1OYjb7DKDsej3keUAFcyrWzHM+AAGEAQEk8MOMcABtRAAAACkGehkURLDf/ARcAAABJAZ6ldEM/3FQHfL5D/IFrM5HSaRyX/PygEb5O5NWix8kRfKMlgakdzOj7WuONKKwjd8HcO+lGjQjcCJqk4NW1ey1qMW+DI+N58wAAAAgBnqdqQz8BLwAAADFBmqxJqEFsmUwIIf9fYrN8gd0GI2+wyg7Ho95HlABXMq1sxzPgABhAEBJPDDjHAAbUAAAACkGeykUVLDf/ARcAAABJAZ7pdEM/3FQHfL5D/IFrM5HSaRyX/PygEb5O5NWix8kRfKMlgakdzOj7WuONKKwjd8HcO+lGjQjcCJqk4NW1ey1qMW+DI+N58gAAAAgBnutqQz8BLwAAADFBmvBJqEFsmUwIIf9fYrN4ulXmg0pCx3PcxWeAKACuZVrZjmfAADCAICSeGHGOAA2pAAAACkGfDkUVLDf/ARcAAAAIAZ8tdEM/AS8AAAAIAZ8vakM/AS8AAAAxQZs0SahBbJlMCH//WXnZ0lz5izwDceT7cvrmsCPGbQ4W9JW0kAGCAOgmUAuu2ABPQAAAAApBn1JFFSw3/wEXAAAASQGfcXRDP9xUB3y+Q/yBazOR0mkcl/z8oBG+TuTVosfJEXyjJYGpHczo+1rjjSisI3fB3DvpRo0I3AiapODVtXstajFvgyPjefIAAAAIAZ9zakM/AS8AAAAxQZt3SahBbJlMCGf/0n3I7egZUNjDMPbIniMbJQGKDwBNCCK6IADnAI0Un5JRkAAwIQAAAApBn5VFFSw3/wEXAAAACAGftmpDPwEv';
export const mockVideo = {
  id: 'mock-video',
  keyFrom: null,
  label: 'Teste de vídeo (simulado, sem IA)',
  models: [{ id: 'mock-video-v1', label: 'Simulador — não gera vídeo real' }],
  durations: [4, 6, 8],
  resolutions: ['720p'],
  aspects: ['9:16', '16:9'],
  async run({ signal, params = {} }) {
    await sleep(Number(params.mockDelay ?? 200), signal);
    return { video: Buffer.from(MOCK_MP4, 'base64'), meta: { simulated: true } };
  },
};

export const VIDEO_PROVIDERS = { veo, 'mock-video': mockVideo };
export const getVideoProvider = (id) => {
  const p = VIDEO_PROVIDERS[id];
  if (!p) throw new Error(`Provedor de vídeo desconhecido: ${id}`);
  return p;
};
