#pragma once

#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>

namespace gd {

// Simple read-only reader for ASSETS.PAK (8.3 DOS archive created by tools/pack_dos_assets.py)
class DosPak {
public:
    struct Entry {
        std::string name;
        uint32_t offset = 0;
        uint32_t size = 0;
    };

    static DosPak& instance() {
        static DosPak pak;
        return pak;
    }

    bool open(const std::string& path) {
        if (loaded_ && path_ == path) return true;
        close();
        fp_ = std::fopen(path.c_str(), "rb");
        if (!fp_) return false;
        if (std::fseek(fp_, 0, SEEK_END) != 0) {
            close();
            return false;
        }
        long fsz = std::ftell(fp_);
        if (fsz < 12 || std::fseek(fp_, 0, SEEK_SET) != 0) {
            close();
            return false;
        }
        const uint64_t fileSize = static_cast<uint64_t>(fsz);
        char magic[8];
        uint32_t count = 0;
        if (std::fread(magic, 1, 8, fp_) != 8 || std::memcmp(magic, "GDPAK001", 8) != 0) {
            close();
            return false;
        }
        if (std::fread(&count, 4, 1, fp_) != 1 || count > 4096) {
            close();
            return false;
        }
        const uint64_t headerEnd = 12ULL + static_cast<uint64_t>(count) * 56ULL;
        if (headerEnd > fileSize) {
            close();
            return false;
        }
        entries_.resize(count);
        for (uint32_t i = 0; i < count; ++i) {
            char rawName[48];
            uint32_t off = 0, sz = 0;
            if (std::fread(rawName, 1, 48, fp_) != 48 ||
                std::fread(&off, 4, 1, fp_) != 1 ||
                std::fread(&sz, 4, 1, fp_) != 1) {
                close();
                return false;
            }
            if (static_cast<uint64_t>(off) > fileSize ||
                static_cast<uint64_t>(sz) > fileSize - static_cast<uint64_t>(off) ||
                off > 0x7FFFFFFFu) {
                close();
                return false;
            }
            rawName[47] = '\0';
            entries_[i].name = rawName;
            entries_[i].offset = off;
            entries_[i].size = sz;
        }
        path_ = path;
        loaded_ = true;
        return true;
    }

    void close() {
        if (fp_) {
            std::fclose(fp_);
            fp_ = nullptr;
        }
        entries_.clear();
        loaded_ = false;
    }

    bool readEntry(const std::string& name, std::vector<uint8_t>& out) {
        if (!loaded_ && !open("ASSETS.PAK")) return false;
        for (const auto& e : entries_) {
            if (e.name == name) {
                out.resize(e.size);
                if (e.size == 0) return true;
                if (std::fseek(fp_, static_cast<long>(e.offset), SEEK_SET) != 0) return false;
                return std::fread(out.data(), 1, e.size, fp_) == e.size;
            }
        }
        return false;
    }

    ~DosPak() { close(); }

private:
    FILE* fp_ = nullptr;
    std::string path_;
    std::vector<Entry> entries_;
    bool loaded_ = false;
};

} // namespace gd
