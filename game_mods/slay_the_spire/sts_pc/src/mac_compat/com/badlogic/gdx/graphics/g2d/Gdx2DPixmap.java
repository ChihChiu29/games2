package com.badlogic.gdx.graphics.g2d;

import com.badlogic.gdx.graphics.GL20;
import com.badlogic.gdx.utils.Disposable;
import com.badlogic.gdx.utils.GdxRuntimeException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;

/**
 * Compatibility bridge for Slay the Spire (libGDX 1.9.5 Java API) running against
 * libGDX 1.12.1 native libraries (macOS ARM64 / Windows x86/x64 / Linux x64).
 *
 * Keeps the exact libGDX 1.9.5 public/package-private API (including static
 * setBlend(int) and setScale(int)), while invoking libGDX 1.12.1's per-pixmap
 * native JNI signatures setBlend(long, int) and setScale(long, int).
 */
public class Gdx2DPixmap implements Disposable {
    public static final int GDX2D_FORMAT_ALPHA = 1;
    public static final int GDX2D_FORMAT_LUMINANCE_ALPHA = 2;
    public static final int GDX2D_FORMAT_RGB888 = 3;
    public static final int GDX2D_FORMAT_RGBA8888 = 4;
    public static final int GDX2D_FORMAT_RGB565 = 5;
    public static final int GDX2D_FORMAT_RGBA4444 = 6;

    public static final int GDX2D_SCALE_NEAREST = 0;
    public static final int GDX2D_SCALE_LINEAR = 1;

    public static final int GDX2D_BLEND_NONE = 0;
    public static final int GDX2D_BLEND_SRC_OVER = 1;

    private static volatile int globalBlend = GDX2D_BLEND_SRC_OVER;
    private static volatile int globalScale = GDX2D_SCALE_LINEAR;

    long basePtr;
    int width;
    int height;
    int format;
    ByteBuffer pixelPtr;
    long[] nativeData = new long[4];

    static {
        setBlend(GDX2D_BLEND_SRC_OVER);
        setScale(GDX2D_SCALE_LINEAR);
    }

    public static int toGlFormat(int format) {
        switch (format) {
            case GDX2D_FORMAT_ALPHA:
                return GL20.GL_ALPHA;
            case GDX2D_FORMAT_LUMINANCE_ALPHA:
                return GL20.GL_LUMINANCE_ALPHA;
            case GDX2D_FORMAT_RGB888:
            case GDX2D_FORMAT_RGB565:
                return GL20.GL_RGB;
            case GDX2D_FORMAT_RGBA8888:
            case GDX2D_FORMAT_RGBA4444:
                return GL20.GL_RGBA;
            default:
                throw new GdxRuntimeException("unknown format: " + format);
        }
    }

    public static int toGlType(int format) {
        switch (format) {
            case GDX2D_FORMAT_ALPHA:
            case GDX2D_FORMAT_LUMINANCE_ALPHA:
            case GDX2D_FORMAT_RGB888:
            case GDX2D_FORMAT_RGBA8888:
                return GL20.GL_UNSIGNED_BYTE;
            case GDX2D_FORMAT_RGB565:
                return GL20.GL_UNSIGNED_SHORT_5_6_5;
            case GDX2D_FORMAT_RGBA4444:
                return GL20.GL_UNSIGNED_SHORT_4_4_4_4;
            default:
                throw new GdxRuntimeException("unknown format: " + format);
        }
    }

    public Gdx2DPixmap(byte[] encodedData, int offset, int len, int requestedFormat) throws IOException {
        pixelPtr = load(nativeData, encodedData, offset, len);
        if (pixelPtr == null) {
            throw new IOException("Error loading pixmap: " + getFailureReason());
        }
        basePtr = nativeData[0];
        width = (int) nativeData[1];
        height = (int) nativeData[2];
        format = (int) nativeData[3];
        if (requestedFormat != 0 && requestedFormat != format) {
            convert(requestedFormat);
        }
    }

    public Gdx2DPixmap(InputStream in, int requestedFormat) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream(1024);
        byte[] buffer = new byte[1024];
        int readBytes;
        while ((readBytes = in.read(buffer)) != -1) {
            bytes.write(buffer, 0, readBytes);
        }
        byte[] data = bytes.toByteArray();
        pixelPtr = load(nativeData, data, 0, data.length);
        if (pixelPtr == null) {
            throw new IOException("Error loading pixmap: " + getFailureReason());
        }
        basePtr = nativeData[0];
        width = (int) nativeData[1];
        height = (int) nativeData[2];
        format = (int) nativeData[3];
        if (requestedFormat != 0 && requestedFormat != format) {
            convert(requestedFormat);
        }
    }

    public Gdx2DPixmap(int width, int height, int format) throws GdxRuntimeException {
        pixelPtr = newPixmap(nativeData, width, height, format);
        if (pixelPtr == null) {
            throw new GdxRuntimeException("Error loading pixmap.");
        }
        basePtr = nativeData[0];
        this.width = (int) nativeData[1];
        this.height = (int) nativeData[2];
        this.format = (int) nativeData[3];
    }

    public Gdx2DPixmap(ByteBuffer pixelPtr, long[] nativeData) {
        this.pixelPtr = pixelPtr;
        this.basePtr = nativeData[0];
        this.width = (int) nativeData[1];
        this.height = (int) nativeData[2];
        this.format = (int) nativeData[3];
    }

    private void convert(int requestedFormat) {
        Gdx2DPixmap pixmap = new Gdx2DPixmap(width, height, requestedFormat);
        setBlend(pixmap.basePtr, GDX2D_BLEND_NONE);
        setScale(pixmap.basePtr, GDX2D_SCALE_NEAREST);
        drawPixmap(this.basePtr, pixmap.basePtr, 0, 0, width, height, 0, 0, width, height);
        dispose();
        this.basePtr = pixmap.basePtr;
        this.format = pixmap.format;
        this.height = pixmap.height;
        this.nativeData = pixmap.nativeData;
        this.pixelPtr = pixmap.pixelPtr;
        this.width = pixmap.width;
    }

    private void syncState() {
        setBlend(basePtr, globalBlend);
        setScale(basePtr, globalScale);
    }

    @Override
    public void dispose() {
        free(basePtr);
    }

    public void clear(int color) {
        clear(basePtr, color);
    }

    public void setPixel(int x, int y, int color) {
        syncState();
        setPixel(basePtr, x, y, color);
    }

    public int getPixel(int x, int y) {
        return getPixel(basePtr, x, y);
    }

    public void drawLine(int x, int y, int x2, int y2, int color) {
        syncState();
        drawLine(basePtr, x, y, x2, y2, color);
    }

    public void drawRect(int x, int y, int width, int height, int color) {
        syncState();
        drawRect(basePtr, x, y, width, height, color);
    }

    public void drawCircle(int x, int y, int radius, int color) {
        syncState();
        drawCircle(basePtr, x, y, radius, color);
    }

    public void fillRect(int x, int y, int width, int height, int color) {
        syncState();
        fillRect(basePtr, x, y, width, height, color);
    }

    public void fillCircle(int x, int y, int radius, int color) {
        syncState();
        fillCircle(basePtr, x, y, radius, color);
    }

    public void fillTriangle(int x1, int y1, int x2, int y2, int x3, int y3, int color) {
        syncState();
        fillTriangle(basePtr, x1, y1, x2, y2, x3, y3, color);
    }

    public void drawPixmap(Gdx2DPixmap src, int srcX, int srcY, int dstX, int dstY, int width, int height) {
        syncState();
        drawPixmap(src.basePtr, basePtr, srcX, srcY, width, height, dstX, dstY, width, height);
    }

    public void drawPixmap(Gdx2DPixmap src, int srcX, int srcY, int srcWidth, int srcHeight,
                           int dstX, int dstY, int dstWidth, int dstHeight) {
        syncState();
        drawPixmap(src.basePtr, basePtr, srcX, srcY, srcWidth, srcHeight, dstX, dstY, dstWidth, dstHeight);
    }

    public static Gdx2DPixmap newPixmap(InputStream in, int requestedFormat) {
        try {
            return new Gdx2DPixmap(in, requestedFormat);
        } catch (IOException e) {
            return null;
        }
    }

    public static Gdx2DPixmap newPixmap(int width, int height, int format) {
        try {
            return new Gdx2DPixmap(width, height, format);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    public ByteBuffer getPixels() {
        return pixelPtr;
    }

    public int getHeight() {
        return height;
    }

    public int getWidth() {
        return width;
    }

    public int getFormat() {
        return format;
    }

    public int getGLInternalFormat() {
        return toGlFormat(format);
    }

    public int getGLFormat() {
        return toGlFormat(format);
    }

    public int getGLType() {
        return toGlType(format);
    }

    public String getFormatString() {
        switch (format) {
            case GDX2D_FORMAT_ALPHA:
                return "alpha";
            case GDX2D_FORMAT_LUMINANCE_ALPHA:
                return "luminance alpha";
            case GDX2D_FORMAT_RGB888:
                return "rgb888";
            case GDX2D_FORMAT_RGBA8888:
                return "rgba8888";
            case GDX2D_FORMAT_RGB565:
                return "rgb565";
            case GDX2D_FORMAT_RGBA4444:
                return "rgba4444";
            default:
                return "unknown";
        }
    }

    /** libGDX 1.9.5 static API kept for binary compatibility with Pixmap & callers. */
    public static void setBlend(int blend) {
        globalBlend = blend;
    }

    /** libGDX 1.9.5 static API kept for binary compatibility with Pixmap & callers. */
    public static void setScale(int scale) {
        globalScale = scale;
    }

    private static native ByteBuffer load(long[] nativeData, byte[] buffer, int offset, int len);

    private static native ByteBuffer newPixmap(long[] nativeData, int width, int height, int format);

    private static native void free(long pixmap);

    private static native void clear(long pixmap, int color);

    private static native void setPixel(long pixmap, int x, int y, int color);

    private static native int getPixel(long pixmap, int x, int y);

    private static native void drawLine(long pixmap, int x, int y, int x2, int y2, int color);

    private static native void drawRect(long pixmap, int x, int y, int width, int height, int color);

    private static native void drawCircle(long pixmap, int x, int y, int radius, int color);

    private static native void fillRect(long pixmap, int x, int y, int width, int height, int color);

    private static native void fillCircle(long pixmap, int x, int y, int radius, int color);

    private static native void fillTriangle(long pixmap, int x1, int y1, int x2, int y2, int x3, int y3, int color);

    private static native void drawPixmap(long src, long dst, int srcX, int srcY, int srcWidth, int srcHeight,
                                          int dstX, int dstY, int dstWidth, int dstHeight);

    /** libGDX 1.12.1 native per-pixmap JNI signatures. */
    private static native void setBlend(long src, int blend);

    private static native void setScale(long src, int scale);

    public static native String getFailureReason();
}
