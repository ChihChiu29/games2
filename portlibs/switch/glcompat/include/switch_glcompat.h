#ifndef __SWITCH_GLCOMPAT_H__
#define __SWITCH_GLCOMPAT_H__

#ifdef __cplusplus
extern "C" {
#endif

/* Call once after SDL_GL_MakeCurrent() / eglMakeCurrent() with a desktop OpenGL context.
 * Resolves all OpenGL 1.x compatibility entrypoints via eglGetProcAddress().
 * Returns 0 on success, non-zero if critical entrypoints failed to resolve.
 */
int switch_glcompat_init(void);

#ifdef __cplusplus
}
#endif

#endif /* __SWITCH_GLCOMPAT_H__ */
