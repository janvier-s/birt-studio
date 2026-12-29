// Run native inference in a child so cancellation or a driver crash cannot stop the server.
import { buffer } from 'node:stream/consumers';
import { transcribe } from 'transcribe-cpp';

const [model, language] = process.argv.slice(2);
const sound = await buffer(process.stdin);
const pcm = new Float32Array(Math.floor(sound.length / 2));
for (let i = 0; i < pcm.length; i++) pcm[i] = sound.readInt16LE(i * 2) / 32768;
try {
  const result = await transcribe(model, pcm, { language });
  process.stdout.write(result.text);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
