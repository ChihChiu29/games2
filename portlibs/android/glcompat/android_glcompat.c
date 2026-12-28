/*
 * Switch OpenGL ES 1.1 Compatibility Shim + minimal GLU.
 *
 * Bridges T-Engine4's OpenGL 1.x fixed-function calls onto Nintendo Switch's
 * native GLESv1_CM driver (libGLESv1_CM + libEGL + libglapi + libdrm_nouveau),
 * the exact same driver stack proven in DCSS Switch under Eden & hardware.
 */

#include <EGL/egl.h>
#include <GLES/gl.h>
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef double GLdouble;
typedef double GLclampd;
typedef unsigned int GLbitfield;

#ifndef GL_QUADS
#define GL_QUADS 0x0007
#endif
#ifndef GL_VIEWPORT_BIT
#define GL_VIEWPORT_BIT 0x00000800
#endif
#ifndef GL_CLAMP
#define GL_CLAMP 0x2900
#endif

#include <GL/glu.h>
#include "switch_glcompat.h"

#ifndef GL_BGRA
#define GL_BGRA 0x80E1
#endif
#ifndef GL_BGR
#define GL_BGR 0x80E0
#endif

static void *s_gles_lib = NULL;

static void *resolve_gles_proc(const char *name)
{
    if (!s_gles_lib) {
        s_gles_lib = dlopen("libGLESv1_CM.so", RTLD_NOW | RTLD_LOCAL);
    }
    void *p = s_gles_lib ? dlsym(s_gles_lib, name) : NULL;
    if (!p) p = (void *)eglGetProcAddress(name);
    return p;
}

#define DECL_GL(ret, name, args) \
    typedef ret (*pfn_##name) args; \
    static pfn_##name fn_##name = NULL;

#define LOAD_GL(name) \
    do { \
        fn_##name = (pfn_##name)resolve_gles_proc(#name); \
        if (!fn_##name) { \
            printf("[glcompat] WARNING: failed to resolve %s\n", #name); \
            missing++; \
        } \
    } while (0)

DECL_GL(void, glBindTexture, (GLenum target, GLuint texture))
DECL_GL(void, glBlendFunc, (GLenum sfactor, GLenum dfactor))
DECL_GL(void, glClear, (GLbitfield mask))
DECL_GL(void, glClearColor, (GLclampf r, GLclampf g, GLclampf b, GLclampf a))
DECL_GL(void, glClearDepthf, (GLclampf depth))
DECL_GL(void, glColor4f, (GLfloat r, GLfloat g, GLfloat b, GLfloat a))
DECL_GL(void, glColor4ub, (GLubyte r, GLubyte g, GLubyte b, GLubyte a))
DECL_GL(void, glColorMask, (GLboolean r, GLboolean g, GLboolean b, GLboolean a))
DECL_GL(void, glColorPointer, (GLint size, GLenum type, GLsizei stride, const GLvoid *ptr))
DECL_GL(void, glCopyTexSubImage2D, (GLenum target, GLint level, GLint xoffset, GLint yoffset, GLint x, GLint y, GLsizei width, GLsizei height))
DECL_GL(void, glCullFace, (GLenum mode))
DECL_GL(void, glDeleteTextures, (GLsizei n, const GLuint *textures))
DECL_GL(void, glDepthFunc, (GLenum func))
DECL_GL(void, glDepthMask, (GLboolean flag))
DECL_GL(void, glDisable, (GLenum cap))
DECL_GL(void, glDisableClientState, (GLenum cap))
DECL_GL(void, glDrawArrays, (GLenum mode, GLint first, GLsizei count))
DECL_GL(void, glDrawElements, (GLenum mode, GLsizei count, GLenum type, const GLvoid *indices))
DECL_GL(void, glEnable, (GLenum cap))
DECL_GL(void, glEnableClientState, (GLenum cap))
DECL_GL(void, glFinish, (void))
DECL_GL(void, glFlush, (void))
DECL_GL(void, glFrontFace, (GLenum mode))
DECL_GL(void, glGenTextures, (GLsizei n, GLuint *textures))
DECL_GL(GLenum, glGetError, (void))
DECL_GL(void, glGetBooleanv, (GLenum pname, GLboolean *params))
DECL_GL(void, glGetFloatv, (GLenum pname, GLfloat *params))
DECL_GL(void, glGetIntegerv, (GLenum pname, GLint *params))
DECL_GL(const GLubyte *, glGetString, (GLenum name))
DECL_GL(void, glHint, (GLenum target, GLenum mode))
DECL_GL(GLboolean, glIsEnabled, (GLenum cap))
DECL_GL(GLboolean, glIsTexture, (GLuint texture))
DECL_GL(void, glLineWidth, (GLfloat width))
DECL_GL(void, glLoadIdentity, (void))
DECL_GL(void, glLoadMatrixf, (const GLfloat *m))
DECL_GL(void, glMatrixMode, (GLenum mode))
DECL_GL(void, glMultMatrixf, (const GLfloat *m))
DECL_GL(void, glOrthof, (GLfloat left, GLfloat right, GLfloat bottom, GLfloat top, GLfloat near_val, GLfloat far_val))
DECL_GL(void, glPixelStorei, (GLenum pname, GLint param))
DECL_GL(void, glPointSize, (GLfloat size))
DECL_GL(void, glPopMatrix, (void))
DECL_GL(void, glPushMatrix, (void))
DECL_GL(void, glReadPixels, (GLint x, GLint y, GLsizei width, GLsizei height, GLenum format, GLenum type, GLvoid *pixels))
DECL_GL(void, glRotatef, (GLfloat angle, GLfloat x, GLfloat y, GLfloat z))
DECL_GL(void, glScalef, (GLfloat x, GLfloat y, GLfloat z))
DECL_GL(void, glScissor, (GLint x, GLint y, GLsizei width, GLsizei height))
DECL_GL(void, glShadeModel, (GLenum mode))
DECL_GL(void, glTexCoordPointer, (GLint size, GLenum type, GLsizei stride, const GLvoid *ptr))
DECL_GL(void, glTexEnvf, (GLenum target, GLenum pname, GLfloat param))
DECL_GL(void, glTexEnvi, (GLenum target, GLenum pname, GLint param))
DECL_GL(void, glTexImage2D, (GLenum target, GLint level, GLint internalFormat, GLsizei width, GLsizei height, GLint border, GLenum format, GLenum type, const GLvoid *pixels))
DECL_GL(void, glTexParameterf, (GLenum target, GLenum pname, GLfloat param))
DECL_GL(void, glTexParameteri, (GLenum target, GLenum pname, GLint param))
DECL_GL(void, glTexSubImage2D, (GLenum target, GLint level, GLint xoffset, GLint yoffset, GLsizei width, GLsizei height, GLenum format, GLenum type, const GLvoid *pixels))
DECL_GL(void, glTranslatef, (GLfloat x, GLfloat y, GLfloat z))
DECL_GL(void, glVertexPointer, (GLint size, GLenum type, GLsizei stride, const GLvoid *ptr))
DECL_GL(void, glViewport, (GLint x, GLint y, GLsizei width, GLsizei height))

int switch_glcompat_init(void)
{
    int missing = 0;
    LOAD_GL(glBindTexture);
    LOAD_GL(glBlendFunc);
    LOAD_GL(glClear);
    LOAD_GL(glClearColor);
    LOAD_GL(glClearDepthf);
    LOAD_GL(glColor4f);
    LOAD_GL(glColor4ub);
    LOAD_GL(glColorMask);
    LOAD_GL(glColorPointer);
    LOAD_GL(glCopyTexSubImage2D);
    LOAD_GL(glCullFace);
    LOAD_GL(glDeleteTextures);
    LOAD_GL(glDepthFunc);
    LOAD_GL(glDepthMask);
    LOAD_GL(glDisable);
    LOAD_GL(glDisableClientState);
    LOAD_GL(glDrawArrays);
    LOAD_GL(glDrawElements);
    LOAD_GL(glEnable);
    LOAD_GL(glEnableClientState);
    LOAD_GL(glFinish);
    LOAD_GL(glFlush);
    LOAD_GL(glFrontFace);
    LOAD_GL(glGenTextures);
    LOAD_GL(glGetError);
    LOAD_GL(glGetBooleanv);
    LOAD_GL(glGetFloatv);
    LOAD_GL(glGetIntegerv);
    LOAD_GL(glGetString);
    LOAD_GL(glHint);
    LOAD_GL(glIsEnabled);
    LOAD_GL(glIsTexture);
    LOAD_GL(glLineWidth);
    LOAD_GL(glLoadIdentity);
    LOAD_GL(glLoadMatrixf);
    LOAD_GL(glMatrixMode);
    LOAD_GL(glMultMatrixf);
    LOAD_GL(glOrthof);
    LOAD_GL(glPixelStorei);
    LOAD_GL(glPointSize);
    LOAD_GL(glPopMatrix);
    LOAD_GL(glPushMatrix);
    LOAD_GL(glReadPixels);
    LOAD_GL(glRotatef);
    LOAD_GL(glScalef);
    LOAD_GL(glScissor);
    LOAD_GL(glShadeModel);
    LOAD_GL(glTexCoordPointer);
    LOAD_GL(glTexEnvf);
    LOAD_GL(glTexEnvi);
    LOAD_GL(glTexImage2D);
    LOAD_GL(glTexParameterf);
    LOAD_GL(glTexParameteri);
    LOAD_GL(glTexSubImage2D);
    LOAD_GL(glTranslatef);
    LOAD_GL(glVertexPointer);
    LOAD_GL(glViewport);
    printf("[glcompat-gles1] initialized (missing=%d)\n", missing);
    return missing;
}

/* Viewport attribute stack for glPushAttrib(GL_VIEWPORT_BIT) / glPopAttrib() */
static GLint s_vp_stack[16][4];
static int s_vp_top = 0;

void glPushAttrib(GLbitfield mask)
{
    if ((mask & GL_VIEWPORT_BIT) && s_vp_top < 16 && fn_glGetIntegerv) {
        fn_glGetIntegerv(GL_VIEWPORT, s_vp_stack[s_vp_top++]);
    }
}

void glPopAttrib(void)
{
    if (s_vp_top > 0 && fn_glViewport) {
        s_vp_top--;
        fn_glViewport(s_vp_stack[s_vp_top][0], s_vp_stack[s_vp_top][1],
                      s_vp_stack[s_vp_top][2], s_vp_stack[s_vp_top][3]);
    }
}

/* GL_QUADS -> GL_TRIANGLES index buffer (GL_UNSIGNED_SHORT for GLES 1.1) */
static GLushort *s_quad_idx = NULL;
static GLsizei s_quad_cap = 0;

static void ensure_quad_idx(GLsizei num_quads)
{
    if (num_quads <= s_quad_cap) return;
    GLsizei cap = num_quads < 1024 ? 1024 : num_quads * 2;
    if (cap > 16380) cap = 16380;
    GLushort *buf = (GLushort *)realloc(s_quad_idx, (size_t)cap * 6 * sizeof(GLushort));
    if (!buf) return;
    for (GLsizei q = s_quad_cap; q < cap; q++) {
        GLushort v = (GLushort)(q * 4);
        buf[q * 6 + 0] = v + 0;
        buf[q * 6 + 1] = v + 1;
        buf[q * 6 + 2] = v + 2;
        buf[q * 6 + 3] = v + 0;
        buf[q * 6 + 4] = v + 2;
        buf[q * 6 + 5] = v + 3;
    }
    s_quad_idx = buf;
    s_quad_cap = cap;
}

void glDrawArrays(GLenum mode, GLint first, GLsizei count)
{
    if (mode == GL_QUADS && count >= 4 && fn_glDrawElements) {
        GLsizei quads = count / 4;
        if (first == 0 && quads <= 16380) {
            ensure_quad_idx(quads);
            if (s_quad_idx && quads <= s_quad_cap) {
                fn_glDrawElements(GL_TRIANGLES, quads * 6, GL_UNSIGNED_SHORT, s_quad_idx);
                return;
            }
        }
        /* Chunked fallback for non-zero first or >16380 quads */
        GLushort chunk[6 * 256];
        GLsizei q_done = 0;
        while (q_done < quads) {
            GLsizei batch = quads - q_done;
            if (batch > 256) batch = 256;
            for (GLsizei i = 0; i < batch; i++) {
                GLushort v = (GLushort)(first + (q_done + i) * 4);
                chunk[i * 6 + 0] = v + 0;
                chunk[i * 6 + 1] = v + 1;
                chunk[i * 6 + 2] = v + 2;
                chunk[i * 6 + 3] = v + 0;
                chunk[i * 6 + 4] = v + 2;
                chunk[i * 6 + 5] = v + 3;
            }
            fn_glDrawElements(GL_TRIANGLES, batch * 6, GL_UNSIGNED_SHORT, chunk);
            q_done += batch;
        }
        return;
    }
    if (fn_glDrawArrays) fn_glDrawArrays(mode, first, count);
}

/* Convert BGRA/BGR -> RGBA/RGB for GLES 1.1 texture uploads */
static unsigned char *swap_rb(const GLvoid *pixels, GLsizei width, GLsizei height, int bpp)
{
    if (!pixels || width <= 0 || height <= 0) return NULL;
    size_t count = (size_t)width * (size_t)height;
    unsigned char *dst = (unsigned char *)malloc(count * (size_t)bpp);
    if (!dst) return NULL;
    const unsigned char *src = (const unsigned char *)pixels;
    if (bpp == 4) {
        for (size_t i = 0; i < count; i++) {
            dst[i * 4 + 0] = src[i * 4 + 2];
            dst[i * 4 + 1] = src[i * 4 + 1];
            dst[i * 4 + 2] = src[i * 4 + 0];
            dst[i * 4 + 3] = src[i * 4 + 3];
        }
    } else {
        for (size_t i = 0; i < count; i++) {
            dst[i * 3 + 0] = src[i * 3 + 2];
            dst[i * 3 + 1] = src[i * 3 + 1];
            dst[i * 3 + 2] = src[i * 3 + 0];
        }
    }
    return dst;
}

void glTexImage2D(GLenum target, GLint level, GLint internalFormat, GLsizei width, GLsizei height, GLint border, GLenum format, GLenum type, const GLvoid *pixels)
{
    if (!fn_glTexImage2D) return;
    unsigned char *tmp = NULL;
    GLint prev_unpack = 4;
    int restore_unpack = 0;
    if (format == GL_BGRA) {
        tmp = swap_rb(pixels, width, height, 4);
        format = GL_RGBA;
        internalFormat = GL_RGBA;
        pixels = tmp ? (const GLvoid *)tmp : pixels;
    } else if (format == GL_BGR) {
        tmp = swap_rb(pixels, width, height, 3);
        format = GL_RGB;
        internalFormat = GL_RGB;
        if (tmp) {
            pixels = (const GLvoid *)tmp;
            if (fn_glGetIntegerv && fn_glPixelStorei) {
                fn_glGetIntegerv(GL_UNPACK_ALIGNMENT, &prev_unpack);
                if (prev_unpack != 1) {
                    fn_glPixelStorei(GL_UNPACK_ALIGNMENT, 1);
                    restore_unpack = 1;
                }
            }
        }
    } else {
        if (internalFormat == 3) internalFormat = GL_RGB;
        else if (internalFormat == 4) internalFormat = GL_RGBA;
        if (internalFormat != (GLint)format) internalFormat = (GLint)format;
    }
    fn_glTexImage2D(target, level, internalFormat, width, height, 0, format, type, pixels);
    if (restore_unpack) fn_glPixelStorei(GL_UNPACK_ALIGNMENT, prev_unpack);
    if (tmp) free(tmp);
}

void glTexSubImage2D(GLenum target, GLint level, GLint xoffset, GLint yoffset, GLsizei width, GLsizei height, GLenum format, GLenum type, const GLvoid *pixels)
{
    if (!fn_glTexSubImage2D) return;
    unsigned char *tmp = NULL;
    GLint prev_unpack = 4;
    int restore_unpack = 0;
    if (format == GL_BGRA) {
        tmp = swap_rb(pixels, width, height, 4);
        format = GL_RGBA;
        pixels = tmp ? (const GLvoid *)tmp : pixels;
    } else if (format == GL_BGR) {
        tmp = swap_rb(pixels, width, height, 3);
        format = GL_RGB;
        if (tmp) {
            pixels = (const GLvoid *)tmp;
            if (fn_glGetIntegerv && fn_glPixelStorei) {
                fn_glGetIntegerv(GL_UNPACK_ALIGNMENT, &prev_unpack);
                if (prev_unpack != 1) {
                    fn_glPixelStorei(GL_UNPACK_ALIGNMENT, 1);
                    restore_unpack = 1;
                }
            }
        }
    }
    fn_glTexSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixels);
    if (restore_unpack) fn_glPixelStorei(GL_UNPACK_ALIGNMENT, prev_unpack);
    if (tmp) free(tmp);
}

void glBindTexture(GLenum target, GLuint texture) { if (fn_glBindTexture) fn_glBindTexture(target, texture); }
void glBlendFunc(GLenum sfactor, GLenum dfactor) { if (fn_glBlendFunc) fn_glBlendFunc(sfactor, dfactor); }
void glClear(GLbitfield mask) { if (fn_glClear) fn_glClear(mask); }
void glClearColor(GLclampf r, GLclampf g, GLclampf b, GLclampf a) { if (fn_glClearColor) fn_glClearColor(r, g, b, a); }
void glClearDepth(GLclampd depth) { if (fn_glClearDepthf) fn_glClearDepthf((GLclampf)depth); }
void glColor4f(GLfloat r, GLfloat g, GLfloat b, GLfloat a) { if (fn_glColor4f) fn_glColor4f(r, g, b, a); }
void glColor4ub(GLubyte r, GLubyte g, GLubyte b, GLubyte a) { if (fn_glColor4ub) fn_glColor4ub(r, g, b, a); }
void glColorMask(GLboolean r, GLboolean g, GLboolean b, GLboolean a) { if (fn_glColorMask) fn_glColorMask(r, g, b, a); }
void glColorPointer(GLint size, GLenum type, GLsizei stride, const GLvoid *ptr) { if (fn_glColorPointer) fn_glColorPointer(size, type, stride, ptr); }
void glCopyTexSubImage2D(GLenum target, GLint level, GLint xoffset, GLint yoffset, GLint x, GLint y, GLsizei width, GLsizei height) { if (fn_glCopyTexSubImage2D) fn_glCopyTexSubImage2D(target, level, xoffset, yoffset, x, y, width, height); }
void glCullFace(GLenum mode) { if (fn_glCullFace) fn_glCullFace(mode); }
void glDeleteTextures(GLsizei n, const GLuint *textures) { if (fn_glDeleteTextures) fn_glDeleteTextures(n, textures); }
void glDepthFunc(GLenum func) { if (fn_glDepthFunc) fn_glDepthFunc(func); }
void glDepthMask(GLboolean flag) { if (fn_glDepthMask) fn_glDepthMask(flag); }
void glDisable(GLenum cap) { if (fn_glDisable) fn_glDisable(cap); }
void glDisableClientState(GLenum cap) { if (fn_glDisableClientState) fn_glDisableClientState(cap); }
void glDrawElements(GLenum mode, GLsizei count, GLenum type, const GLvoid *indices) { if (fn_glDrawElements) fn_glDrawElements(mode, count, type, indices); }
void glEnable(GLenum cap) { if (fn_glEnable) fn_glEnable(cap); }
void glEnableClientState(GLenum cap) { if (fn_glEnableClientState) fn_glEnableClientState(cap); }
void glFinish(void) { if (fn_glFinish) fn_glFinish(); }
void glFlush(void) { if (fn_glFlush) fn_glFlush(); }
void glFrontFace(GLenum mode) { if (fn_glFrontFace) fn_glFrontFace(mode); }
void glGenTextures(GLsizei n, GLuint *textures) { if (fn_glGenTextures) fn_glGenTextures(n, textures); }
GLenum glGetError(void) { return fn_glGetError ? fn_glGetError() : GL_NO_ERROR; }
void glGetBooleanv(GLenum pname, GLboolean *params) { if (fn_glGetBooleanv) fn_glGetBooleanv(pname, params); }
void glGetFloatv(GLenum pname, GLfloat *params) { if (fn_glGetFloatv) fn_glGetFloatv(pname, params); }
void glGetIntegerv(GLenum pname, GLint *params) { if (fn_glGetIntegerv) fn_glGetIntegerv(pname, params); }
const GLubyte *glGetString(GLenum name) { return fn_glGetString ? fn_glGetString(name) : (const GLubyte *)""; }
void glGetTexImage(GLenum target, GLint level, GLenum format, GLenum type, GLvoid *pixels) { (void)target; (void)level; (void)format; (void)type; (void)pixels; }
void glGetTexLevelParameteriv(GLenum target, GLint level, GLenum pname, GLint *params) { (void)target; (void)level; (void)pname; if (params) *params = 0; }
void glHint(GLenum target, GLenum mode) { if (fn_glHint) fn_glHint(target, mode); }
GLboolean glIsEnabled(GLenum cap) { return fn_glIsEnabled ? fn_glIsEnabled(cap) : GL_FALSE; }
GLboolean glIsTexture(GLuint texture) { return fn_glIsTexture ? fn_glIsTexture(texture) : GL_FALSE; }
void glLineWidth(GLfloat width) { if (fn_glLineWidth) fn_glLineWidth(width); }
void glLoadIdentity(void) { if (fn_glLoadIdentity) fn_glLoadIdentity(); }
void glLoadMatrixf(const GLfloat *m) { if (fn_glLoadMatrixf) fn_glLoadMatrixf(m); }
void glMatrixMode(GLenum mode) { if (fn_glMatrixMode) fn_glMatrixMode(mode); }
void glMultMatrixf(const GLfloat *m) { if (fn_glMultMatrixf) fn_glMultMatrixf(m); }
void glOrtho(GLdouble left, GLdouble right, GLdouble bottom, GLdouble top, GLdouble near_val, GLdouble far_val) { if (fn_glOrthof) fn_glOrthof((GLfloat)left, (GLfloat)right, (GLfloat)bottom, (GLfloat)top, (GLfloat)near_val, (GLfloat)far_val); }
void glPixelStorei(GLenum pname, GLint param) { if (fn_glPixelStorei) fn_glPixelStorei(pname, param); }
void glPointSize(GLfloat size) { if (fn_glPointSize) fn_glPointSize(size); }
void glPopMatrix(void) { if (fn_glPopMatrix) fn_glPopMatrix(); }
void glPushMatrix(void) { if (fn_glPushMatrix) fn_glPushMatrix(); }
void glReadPixels(GLint x, GLint y, GLsizei width, GLsizei height, GLenum format, GLenum type, GLvoid *pixels)
{
    if (!fn_glReadPixels || !pixels || width <= 0 || height <= 0) return;
    if (format == GL_RGB && type == GL_UNSIGNED_BYTE) {
        /* OpenGL ES 1.1 only guarantees GL_RGBA + GL_UNSIGNED_BYTE for glReadPixels. */
        size_t count = (size_t)width * (size_t)height;
        unsigned char *rgba = (unsigned char *)malloc(count * 4);
        if (rgba) {
            GLint prev_pack = 4;
            if (fn_glGetIntegerv) fn_glGetIntegerv(GL_PACK_ALIGNMENT, &prev_pack);
            if (fn_glPixelStorei && prev_pack != 1) fn_glPixelStorei(GL_PACK_ALIGNMENT, 1);
            fn_glReadPixels(x, y, width, height, GL_RGBA, GL_UNSIGNED_BYTE, rgba);
            if (fn_glPixelStorei && prev_pack != 1) fn_glPixelStorei(GL_PACK_ALIGNMENT, prev_pack);
            size_t row_bytes = (size_t)width * 3;
            size_t stride = (prev_pack > 1) ? ((row_bytes + (size_t)prev_pack - 1) & ~((size_t)prev_pack - 1)) : row_bytes;
            unsigned char *dst = (unsigned char *)pixels;
            for (GLsizei row = 0; row < height; row++) {
                const unsigned char *s = rgba + (size_t)row * (size_t)width * 4;
                unsigned char *d = dst + (size_t)row * stride;
                for (GLsizei col = 0; col < width; col++) {
                    d[col * 3 + 0] = s[col * 4 + 0];
                    d[col * 3 + 1] = s[col * 4 + 1];
                    d[col * 3 + 2] = s[col * 4 + 2];
                }
            }
            free(rgba);
            return;
        }
    }
    fn_glReadPixels(x, y, width, height, format, type, pixels);
}
void glRotatef(GLfloat angle, GLfloat x, GLfloat y, GLfloat z) { if (fn_glRotatef) fn_glRotatef(angle, x, y, z); }
void glScalef(GLfloat x, GLfloat y, GLfloat z) { if (fn_glScalef) fn_glScalef(x, y, z); }
void glScissor(GLint x, GLint y, GLsizei width, GLsizei height) { if (fn_glScissor) fn_glScissor(x, y, width, height); }
void glShadeModel(GLenum mode) { if (fn_glShadeModel) fn_glShadeModel(mode); }
void glTexCoordPointer(GLint size, GLenum type, GLsizei stride, const GLvoid *ptr) { if (fn_glTexCoordPointer) fn_glTexCoordPointer(size, type, stride, ptr); }
void glTexEnvf(GLenum target, GLenum pname, GLfloat param) { if (fn_glTexEnvf) fn_glTexEnvf(target, pname, param); }
void glTexEnvi(GLenum target, GLenum pname, GLint param) { if (fn_glTexEnvi) fn_glTexEnvi(target, pname, param); }
void glTexParameterf(GLenum target, GLenum pname, GLfloat param) { if (fn_glTexParameterf) fn_glTexParameterf(target, pname, param); }
void glTexParameteri(GLenum target, GLenum pname, GLint param) { if (fn_glTexParameteri) fn_glTexParameteri(target, pname, param); }
void glTranslatef(GLfloat x, GLfloat y, GLfloat z) { if (fn_glTranslatef) fn_glTranslatef(x, y, z); }
void glVertexPointer(GLint size, GLenum type, GLsizei stride, const GLvoid *ptr) { if (fn_glVertexPointer) fn_glVertexPointer(size, type, stride, ptr); }
void glViewport(GLint x, GLint y, GLsizei width, GLsizei height) { if (fn_glViewport) fn_glViewport(x, y, width, height); }
void glBegin(GLenum mode) { (void)mode; }
void glEnd(void) {}
void glVertex2f(GLfloat x, GLfloat y) { (void)x; (void)y; }
void glVertex3f(GLfloat x, GLfloat y, GLfloat z) { (void)x; (void)y; (void)z; }
void glTexCoord2f(GLfloat s, GLfloat t) { (void)s; (void)t; }
void glNormal3f(GLfloat nx, GLfloat ny, GLfloat nz) { (void)nx; (void)ny; (void)nz; }

/* Minimal GLU helpers */
struct GLUquadric {
    GLenum normals;
    GLboolean texture;
};

const GLubyte *gluErrorString(GLenum error)
{
    switch (error) {
        case GL_NO_ERROR:          return (const GLubyte *)"no error";
        case GL_INVALID_ENUM:      return (const GLubyte *)"invalid enumerant";
        case GL_INVALID_VALUE:     return (const GLubyte *)"invalid value";
        case GL_INVALID_OPERATION: return (const GLubyte *)"invalid operation";
        case GL_STACK_OVERFLOW:    return (const GLubyte *)"stack overflow";
        case GL_STACK_UNDERFLOW:   return (const GLubyte *)"stack underflow";
        case GL_OUT_OF_MEMORY:     return (const GLubyte *)"out of memory";
        default:                   return (const GLubyte *)"unknown GL error";
    }
}

GLUquadric *gluNewQuadric(void) { return (GLUquadric *)calloc(1, sizeof(GLUquadric)); }
void gluDeleteQuadric(GLUquadric *quad) { free(quad); }
void gluQuadricNormals(GLUquadric *quad, GLenum normal) { if (quad) quad->normals = normal; }
void gluQuadricTexture(GLUquadric *quad, GLboolean texture) { if (quad) quad->texture = texture; }
void gluSphere(GLUquadric *quad, GLdouble radius, GLint slices, GLint stacks) { (void)quad; (void)radius; (void)slices; (void)stacks; }
