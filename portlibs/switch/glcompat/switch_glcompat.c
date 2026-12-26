/*
 * Switch Mesa Desktop OpenGL 1.x Compatibility Loader + minimal GLU.
 *
 * switch-mesa (libEGL.a + libglapi.a + libdrm_nouveau.a) implements full
 * desktop OpenGL Compatibility Profile entrypoints, exposed dynamically via
 * eglGetProcAddress(). This library exports standard GL 1.x C symbols that
 * forward to the resolved Mesa function pointers.
 */

#include <EGL/egl.h>
#include <GL/gl.h>
#include <GL/glu.h>
#include <stdio.h>
#include <stdlib.h>

#include "switch_glcompat.h"

#define DECL_GL(ret, name, args) \
    typedef ret (*pfn_##name) args; \
    static pfn_##name fn_##name = NULL;

#define LOAD_GL(name) \
    do { \
        fn_##name = (pfn_##name)eglGetProcAddress(#name); \
        if (!fn_##name) { \
            printf("[glcompat] WARNING: failed to resolve %s\n", #name); \
            missing++; \
        } \
    } while (0)

DECL_GL(void, glBindTexture, (GLenum target, GLuint texture))
DECL_GL(void, glBlendFunc, (GLenum sfactor, GLenum dfactor))
DECL_GL(void, glClear, (GLbitfield mask))
DECL_GL(void, glClearColor, (GLclampf r, GLclampf g, GLclampf b, GLclampf a))
DECL_GL(void, glClearDepth, (GLclampd depth))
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
DECL_GL(void, glGetTexImage, (GLenum target, GLint level, GLenum format, GLenum type, GLvoid *pixels))
DECL_GL(void, glGetTexLevelParameteriv, (GLenum target, GLint level, GLenum pname, GLint *params))
DECL_GL(void, glHint, (GLenum target, GLenum mode))
DECL_GL(GLboolean, glIsEnabled, (GLenum cap))
DECL_GL(GLboolean, glIsTexture, (GLuint texture))
DECL_GL(void, glLineWidth, (GLfloat width))
DECL_GL(void, glLoadIdentity, (void))
DECL_GL(void, glLoadMatrixf, (const GLfloat *m))
DECL_GL(void, glMatrixMode, (GLenum mode))
DECL_GL(void, glMultMatrixf, (const GLfloat *m))
DECL_GL(void, glOrtho, (GLdouble left, GLdouble right, GLdouble bottom, GLdouble top, GLdouble near_val, GLdouble far_val))
DECL_GL(void, glPixelStorei, (GLenum pname, GLint param))
DECL_GL(void, glPointSize, (GLfloat size))
DECL_GL(void, glPopAttrib, (void))
DECL_GL(void, glPopMatrix, (void))
DECL_GL(void, glPushAttrib, (GLbitfield mask))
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
DECL_GL(void, glBegin, (GLenum mode))
DECL_GL(void, glEnd, (void))
DECL_GL(void, glVertex2f, (GLfloat x, GLfloat y))
DECL_GL(void, glVertex3f, (GLfloat x, GLfloat y, GLfloat z))
DECL_GL(void, glTexCoord2f, (GLfloat s, GLfloat t))
DECL_GL(void, glNormal3f, (GLfloat nx, GLfloat ny, GLfloat nz))

int switch_glcompat_init(void)
{
    int missing = 0;
    LOAD_GL(glBindTexture);
    LOAD_GL(glBlendFunc);
    LOAD_GL(glClear);
    LOAD_GL(glClearColor);
    LOAD_GL(glClearDepth);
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
    LOAD_GL(glGetTexImage);
    LOAD_GL(glGetTexLevelParameteriv);
    LOAD_GL(glHint);
    LOAD_GL(glIsEnabled);
    LOAD_GL(glIsTexture);
    LOAD_GL(glLineWidth);
    LOAD_GL(glLoadIdentity);
    LOAD_GL(glLoadMatrixf);
    LOAD_GL(glMatrixMode);
    LOAD_GL(glMultMatrixf);
    LOAD_GL(glOrtho);
    LOAD_GL(glPixelStorei);
    LOAD_GL(glPointSize);
    LOAD_GL(glPopAttrib);
    LOAD_GL(glPopMatrix);
    LOAD_GL(glPushAttrib);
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
    LOAD_GL(glBegin);
    LOAD_GL(glEnd);
    LOAD_GL(glVertex2f);
    LOAD_GL(glVertex3f);
    LOAD_GL(glTexCoord2f);
    LOAD_GL(glNormal3f);
    printf("[glcompat] initialized (missing=%d)\n", missing);
    return missing;
}

void glBindTexture(GLenum target, GLuint texture) { if (fn_glBindTexture) fn_glBindTexture(target, texture); }
void glBlendFunc(GLenum sfactor, GLenum dfactor) { if (fn_glBlendFunc) fn_glBlendFunc(sfactor, dfactor); }
void glClear(GLbitfield mask) { if (fn_glClear) fn_glClear(mask); }
void glClearColor(GLclampf r, GLclampf g, GLclampf b, GLclampf a) { if (fn_glClearColor) fn_glClearColor(r, g, b, a); }
void glClearDepth(GLclampd depth) { if (fn_glClearDepth) fn_glClearDepth(depth); }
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
void glDrawArrays(GLenum mode, GLint first, GLsizei count) { if (fn_glDrawArrays) fn_glDrawArrays(mode, first, count); }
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
void glGetTexImage(GLenum target, GLint level, GLenum format, GLenum type, GLvoid *pixels) { if (fn_glGetTexImage) fn_glGetTexImage(target, level, format, type, pixels); }
void glGetTexLevelParameteriv(GLenum target, GLint level, GLenum pname, GLint *params) { if (fn_glGetTexLevelParameteriv) fn_glGetTexLevelParameteriv(target, level, pname, params); }
void glHint(GLenum target, GLenum mode) { if (fn_glHint) fn_glHint(target, mode); }
GLboolean glIsEnabled(GLenum cap) { return fn_glIsEnabled ? fn_glIsEnabled(cap) : GL_FALSE; }
GLboolean glIsTexture(GLuint texture) { return fn_glIsTexture ? fn_glIsTexture(texture) : GL_FALSE; }
void glLineWidth(GLfloat width) { if (fn_glLineWidth) fn_glLineWidth(width); }
void glLoadIdentity(void) { if (fn_glLoadIdentity) fn_glLoadIdentity(); }
void glLoadMatrixf(const GLfloat *m) { if (fn_glLoadMatrixf) fn_glLoadMatrixf(m); }
void glMatrixMode(GLenum mode) { if (fn_glMatrixMode) fn_glMatrixMode(mode); }
void glMultMatrixf(const GLfloat *m) { if (fn_glMultMatrixf) fn_glMultMatrixf(m); }
void glOrtho(GLdouble left, GLdouble right, GLdouble bottom, GLdouble top, GLdouble near_val, GLdouble far_val) { if (fn_glOrtho) fn_glOrtho(left, right, bottom, top, near_val, far_val); }
void glPixelStorei(GLenum pname, GLint param) { if (fn_glPixelStorei) fn_glPixelStorei(pname, param); }
void glPointSize(GLfloat size) { if (fn_glPointSize) fn_glPointSize(size); }
void glPopAttrib(void) { if (fn_glPopAttrib) fn_glPopAttrib(); }
void glPopMatrix(void) { if (fn_glPopMatrix) fn_glPopMatrix(); }
void glPushAttrib(GLbitfield mask) { if (fn_glPushAttrib) fn_glPushAttrib(mask); }
void glPushMatrix(void) { if (fn_glPushMatrix) fn_glPushMatrix(); }
void glReadPixels(GLint x, GLint y, GLsizei width, GLsizei height, GLenum format, GLenum type, GLvoid *pixels) { if (fn_glReadPixels) fn_glReadPixels(x, y, width, height, format, type, pixels); }
void glRotatef(GLfloat angle, GLfloat x, GLfloat y, GLfloat z) { if (fn_glRotatef) fn_glRotatef(angle, x, y, z); }
void glScalef(GLfloat x, GLfloat y, GLfloat z) { if (fn_glScalef) fn_glScalef(x, y, z); }
void glScissor(GLint x, GLint y, GLsizei width, GLsizei height) { if (fn_glScissor) fn_glScissor(x, y, width, height); }
void glShadeModel(GLenum mode) { if (fn_glShadeModel) fn_glShadeModel(mode); }
void glTexCoordPointer(GLint size, GLenum type, GLsizei stride, const GLvoid *ptr) { if (fn_glTexCoordPointer) fn_glTexCoordPointer(size, type, stride, ptr); }
void glTexEnvf(GLenum target, GLenum pname, GLfloat param) { if (fn_glTexEnvf) fn_glTexEnvf(target, pname, param); }
void glTexEnvi(GLenum target, GLenum pname, GLint param) { if (fn_glTexEnvi) fn_glTexEnvi(target, pname, param); }
void glTexImage2D(GLenum target, GLint level, GLint internalFormat, GLsizei width, GLsizei height, GLint border, GLenum format, GLenum type, const GLvoid *pixels) { if (fn_glTexImage2D) fn_glTexImage2D(target, level, internalFormat, width, height, border, format, type, pixels); }
void glTexParameterf(GLenum target, GLenum pname, GLfloat param) { if (fn_glTexParameterf) fn_glTexParameterf(target, pname, param); }
void glTexParameteri(GLenum target, GLenum pname, GLint param) { if (fn_glTexParameteri) fn_glTexParameteri(target, pname, param); }
void glTexSubImage2D(GLenum target, GLint level, GLint xoffset, GLint yoffset, GLsizei width, GLsizei height, GLenum format, GLenum type, const GLvoid *pixels) { if (fn_glTexSubImage2D) fn_glTexSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixels); }
void glTranslatef(GLfloat x, GLfloat y, GLfloat z) { if (fn_glTranslatef) fn_glTranslatef(x, y, z); }
void glVertexPointer(GLint size, GLenum type, GLsizei stride, const GLvoid *ptr) { if (fn_glVertexPointer) fn_glVertexPointer(size, type, stride, ptr); }
void glViewport(GLint x, GLint y, GLsizei width, GLsizei height) { if (fn_glViewport) fn_glViewport(x, y, width, height); }
void glBegin(GLenum mode) { if (fn_glBegin) fn_glBegin(mode); }
void glEnd(void) { if (fn_glEnd) fn_glEnd(); }
void glVertex2f(GLfloat x, GLfloat y) { if (fn_glVertex2f) fn_glVertex2f(x, y); }
void glVertex3f(GLfloat x, GLfloat y, GLfloat z) { if (fn_glVertex3f) fn_glVertex3f(x, y, z); }
void glTexCoord2f(GLfloat s, GLfloat t) { if (fn_glTexCoord2f) fn_glTexCoord2f(s, t); }
void glNormal3f(GLfloat nx, GLfloat ny, GLfloat nz) { if (fn_glNormal3f) fn_glNormal3f(nx, ny, nz); }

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

GLUquadric *gluNewQuadric(void)
{
    GLUquadric *q = (GLUquadric *)calloc(1, sizeof(GLUquadric));
    return q;
}

void gluDeleteQuadric(GLUquadric *quad)
{
    free(quad);
}

void gluQuadricNormals(GLUquadric *quad, GLenum normal)
{
    if (quad) quad->normals = normal;
}

void gluQuadricTexture(GLUquadric *quad, GLboolean texture)
{
    if (quad) quad->texture = texture;
}

void gluSphere(GLUquadric *quad, GLdouble radius, GLint slices, GLint stacks)
{
    (void)quad; (void)radius; (void)slices; (void)stacks;
}
