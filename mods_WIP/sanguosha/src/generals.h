#pragma once

#include <cstdint>
#include <vector>

namespace sgs {

enum class Kingdom : uint8_t {
    Wei = 0, // 魏
    Shu = 1, // 蜀
    Wu  = 2, // 吴
    Qun = 3  // 群
};

enum class Expansion : uint8_t {
    Std = 0,      // 标准
    Wind = 1,     // 风
    Forest = 2,   // 林
    Fire = 3,     // 火
    Mountain = 4  // 山
};

enum class GeneralId : uint8_t {
    // === Standard (25) ===
    CaoCao = 0,     // 曹操 (奸雄/护驾)
    SimaYi,         // 司马懿 (反馈/鬼才)
    XiahouDun,      // 夏侯惇 (刚烈)
    ZhangLiao,      // 张辽 (突袭)
    XuChu,          // 许褚 (裸衣)
    GuoJia,         // 郭嘉 (天妒/遗计)
    ZhenJi,         // 甄姬 (倾国/洛神)
    LiuBei,         // 刘备 (仁德/激将)
    GuanYu,         // 关羽 (武圣)
    ZhangFei,       // 张飞 (咆哮)
    ZhugeLiang,     // 诸葛亮 (观星/空城)
    ZhaoYun,        // 赵云 (龙胆)
    MaChao,         // 马超 (马术/铁骑)
    HuangYueying,   // 黄月英 (集智/奇才)
    SunQuan,        // 孙权 (制衡/救援)
    GanNing,        // 甘宁 (奇袭)
    LuMeng,         // 吕蒙 (克己)
    HuangGai,       // 黄盖 (苦肉)
    ZhouYu,         // 周瑜 (英姿/反间)
    DaQiao,         // 大乔 (国色/流离)
    LuXun,          // 陆逊 (谦逊/连营)
    SunShangxiang,  // 孙尚香 (结姻/枭姬)
    HuaTuo,         // 华佗 (急救/青囊)
    LuBu,           // 吕布 (无双)
    DiaoChan,       // 貂蝉 (离间/闭月)

    // === 风 Wind (8) ===
    XiahouYuan,     // 夏侯渊 (神速)
    CaoRen,         // 曹仁 (据守)
    HuangZhong,     // 黄忠 (烈弓)
    WeiYan,         // 魏延 (狂骨)
    XiaoQiao,       // 小乔 (天香/红颜)
    ZhouTai,        // 周泰 (不屈)
    ZhangJiao,      // 张角 (雷击/鬼道)
    YuJi,           // 于吉 (蛊惑->神算简化版)

    // === 林 Forest (8) ===
    XuHuang,        // 徐晃 (断粮)
    CaoPi,          // 曹丕 (行殇/放逐)
    MengHuo,        // 孟获 (祸首/再起)
    ZhuRong,        // 祝融 (巨象/烈刃)
    SunJian,        // 孙坚 (英魂)
    LuSu,           // 鲁肃 (好施/缔盟)
    DongZhuo,       // 董卓 (酒池/肉林/崩坏)
    JiaXu,          // 贾诩 (完杀/乱武/帷幕)

    // === 火 Fire (8) ===
    DianWei,        // 典韦 (强袭)
    XunYu,          // 荀彧 (驱虎/节命)
    WolongZhuge,    // 卧龙诸葛 (八阵/火计/看破)
    PangTong,       // 庞统 (连环/涅槃)
    TaiShiCi,       // 太史慈 (天义)
    YanLiangWenChou,// 颜良文丑 (双雄)
    YuanShao,       // 袁绍 (乱击)
    PangDe,         // 庞德 (马术/猛进)

    // === 山 Mountain (8) ===
    ZhangHe,        // 张郃 (巧变)
    DengAi,         // 邓艾 (屯田/凿险)
    JiangWei,       // 姜维 (挑衅/志继)
    LiuShan,        // 刘禅 (享乐/放权)
    SunCe,          // 孙策 (激昂/魂姿)
    ZhangZhaoZhangHong, // 二张 (直谏/固政)
    ZuoCi,          // 左慈 (化身)
    CaiWenji,       // 蔡文姬 (悲歌/断肠)

    COUNT
};

struct GeneralDef {
    GeneralId id;
    Kingdom kingdom;
    Expansion exp;
    int maxHp;
    bool isMale;
    const char* nameZh;
    const char* nameEn;
    const char* skillNameZh;
    const char* skillNameEn;
    const char* skillDescZh;
    const char* skillDescEn;
};

const GeneralDef& generalDef(GeneralId id);
const char* kingdomNameZh(Kingdom k);
const char* kingdomNameEn(Kingdom k);
const char* expansionNameZh(Expansion e);
const char* expansionNameEn(Expansion e);
std::vector<GeneralId> allGenerals();

} // namespace sgs
