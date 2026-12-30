package birtstudio;

import java.io.ByteArrayOutputStream;

/** What one request may take of the memory. Each limit can be changed with a variable of the environment, in bytes. */
final class Limits {
    static final long BODY_BYTES = bytes("BIRT_MAX_BODY_BYTES", 50L << 20);
    static final long RENDER_BYTES = bytes("BIRT_MAX_RENDER_BYTES", 100L << 20);

    private Limits() {}

    /** A value that is not a positive number is ignored: a typing mistake must not take the limit away */
    private static long bytes(String name, long usual) {
        String text = System.getenv(name);
        if (text == null || !text.trim().matches("[1-9]\\d{0,9}")) return usual;
        // One array of Java cannot hold more
        return Math.min(Long.parseLong(text.trim()), Integer.MAX_VALUE - 1024);
    }

    static String megabytes(long bytes) {
        return bytes >= 1 << 20 ? (bytes >> 20) + " MB" : bytes + " bytes";
    }

    /** Answered with 413 */
    static final class TooLarge extends RuntimeException {
        TooLarge(String message) {
            super(message);
        }
    }

    /**
     * The file of a render, in memory. The writers of BIRT can hide an error of their stream and go on: `check` tells the
     * truth at the end, and nothing more is kept meanwhile.
     */
    static final class Output extends ByteArrayOutputStream {
        private final long max;
        private final Runnable whenFull;
        private boolean full;

        Output(long max, Runnable whenFull) {
            super(65536);
            this.max = max;
            this.whenFull = whenFull;
        }

        @Override
        public synchronized void write(int b) {
            room(1);
            super.write(b);
        }

        @Override
        public synchronized void write(byte[] bytes, int offset, int length) {
            room(length);
            super.write(bytes, offset, length);
        }

        private void room(int length) {
            if (!full && (long) count + length <= max) return;
            if (!full) {
                full = true;
                // The report fails anyway: its memory is free at once
                buf = new byte[0];
                count = 0;
                whenFull.run();
            }
            throw tooLarge();
        }

        private TooLarge tooLarge() {
            return new TooLarge("The file made from this report is larger than " + megabytes(max) + ". Use fewer rows, or a higher BIRT_MAX_RENDER_BYTES.");
        }

        synchronized void check() {
            if (full) throw tooLarge();
        }
    }
}
