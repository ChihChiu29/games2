#ifndef ANDROID_GL_COMPAT_H
#define ANDROID_GL_COMPAT_H

#include <GLES/gl.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef double GLdouble;
typedef double GLclampd;

#ifndef GL_QUADS
#define GL_QUADS             0x0007
#endif
#ifndef GL_BGRA
#define GL_BGRA              0x80E1
#endif
#ifndef GL_BGR
#define GL_BGR               0x80E0
#endif
#ifndef GL_CLAMP
#define GL_CLAMP             0x2900
#endif
#ifndef GL_VIEWPORT_BIT
#define GL_VIEWPORT_BIT      0x00000800
#endif
#ifndef GL_CURRENT_BIT
#define GL_CURRENT_BIT       0x00000001
#endif
#ifndef GL_ENABLE_BIT
#define GL_ENABLE_BIT        0x00002000
#endif
#ifndef GL_ALL_ATTRIB_BITS
#define GL_ALL_ATTRIB_BITS   0x000FFFFF
#endif
#ifndef GL_RGBA8
#define GL_RGBA8             0x8058
#endif
#ifndef GL_RGB8
#define GL_RGB8              0x8051
#endif
#ifndef GL_TEXTURE_ENV
#define GL_TEXTURE_ENV       0x2300
#endif
#ifndef GL_TEXTURE_ENV_MODE
#define GL_TEXTURE_ENV_MODE  0x2200
#endif
#ifndef GL_MODULATE
#define GL_MODULATE          0x2100
#endif
#ifndef GL_UNPACK_ROW_LENGTH
#define GL_UNPACK_ROW_LENGTH 0x0CF2
#endif
#ifndef GL_DOUBLE
#define GL_DOUBLE            0x140A
#endif
#ifndef GL_UNSIGNED_INT
#define GL_UNSIGNED_INT      0x1405
#endif
#ifndef GL_MULTISAMPLE
#define GL_MULTISAMPLE       0x809D
#endif
#ifndef GL_POINT_SMOOTH
#define GL_POINT_SMOOTH      0x0B10
#endif
#ifndef GL_LINE_SMOOTH
#define GL_LINE_SMOOTH       0x0B20
#endif
#ifndef GL_POLYGON_SMOOTH
#define GL_POLYGON_SMOOTH    0x0B41
#endif
#ifndef GL_TEXTURE_1D
#define GL_TEXTURE_1D        0x0DE0
#endif
#ifndef GL_TEXTURE_3D
#define GL_TEXTURE_3D        0x806F
#endif
#ifndef GL_TEXTURE_CUBE_MAP
#define GL_TEXTURE_CUBE_MAP  0x8513
#endif
#ifndef GL_TEXTURE_RECTANGLE_ARB
#define GL_TEXTURE_RECTANGLE_ARB 0x84F5
#endif
#ifndef GL_FRAMEBUFFER_EXT
#define GL_FRAMEBUFFER_EXT   0x8D40
#endif
#ifndef GL_COLOR_ATTACHMENT0_EXT
#define GL_COLOR_ATTACHMENT0_EXT 0x8CE0
#endif
#ifndef GL_FRAMEBUFFER_COMPLETE_EXT
#define GL_FRAMEBUFFER_COMPLETE_EXT 0x8CD5
#endif
#ifndef GL_RENDERBUFFER_EXT
#define GL_RENDERBUFFER_EXT  0x8D41
#endif
#ifndef GL_DEPTH_ATTACHMENT_EXT
#define GL_DEPTH_ATTACHMENT_EXT 0x8D00
#endif
#ifndef GL_DEPTH_COMPONENT24
#define GL_DEPTH_COMPONENT24 0x81A6
#endif

void glOrtho(GLdouble left, GLdouble right, GLdouble bottom, GLdouble top, GLdouble near_val, GLdouble far_val);
void glClearDepth(GLclampd depth);
void glPushAttrib(GLbitfield mask);
void glPopAttrib(void);
void glBegin(GLenum mode);
void glEnd(void);
void glVertex2f(GLfloat x, GLfloat y);
void glVertex2i(GLint x, GLint y);
void glVertex3f(GLfloat x, GLfloat y, GLfloat z);
void glTexCoord2f(GLfloat s, GLfloat t);
void glColor3f(GLfloat r, GLfloat g, GLfloat b);
void glColor4ub(GLubyte r, GLubyte g, GLubyte b, GLubyte a);
void glScaled(GLdouble x, GLdouble y, GLdouble z);
void glTranslated(GLdouble x, GLdouble y, GLdouble z);
void glRotated(GLdouble angle, GLdouble x, GLdouble y, GLdouble z);

#ifdef __cplusplus
}
#endif
#endif
