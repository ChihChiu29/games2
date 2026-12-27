#ifndef __SWITCH_GLU_H__
#define __SWITCH_GLU_H__

#include <GL/gl.h>

#ifdef __cplusplus
extern "C" {
#endif

#define GLU_SMOOTH 100000
#define GLU_FLAT   100001
#define GLU_NONE   100002

typedef struct GLUquadric GLUquadric;
typedef struct GLUquadric GLUquadricObj;

const GLubyte *gluErrorString(GLenum error);
GLUquadric *gluNewQuadric(void);
void gluDeleteQuadric(GLUquadric *quad);
void gluQuadricNormals(GLUquadric *quad, GLenum normal);
void gluQuadricTexture(GLUquadric *quad, GLboolean texture);
void gluSphere(GLUquadric *quad, GLdouble radius, GLint slices, GLint stacks);

#ifdef __cplusplus
}
#endif

#endif /* __SWITCH_GLU_H__ */
