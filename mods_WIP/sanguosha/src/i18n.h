#pragma once

namespace sgs {

enum class Lang {
    ZH = 0,
    EN = 1
};

inline const char* tr(Lang lang, const char* zh, const char* en) {
    return (lang == Lang::ZH) ? zh : en;
}

} // namespace sgs
