# v4.1.0.14 装备复核清单

296 loadouts; 47/88 uniques, 14/18 sets with E01 effects

由 `npm run -s test:v41-gear-effects -- --table` 生成。逐行断言穿戴、同步、卸装；消费者列对应共享战斗对照，不代表逐件通关。— 表示不涉及 E01，并非没有其他效果。

|来源|E01 字段|消费者正例/反例|卸装|
|---|---|---|---|
|雷穹折光镜 (v41_uniq_storm_prism)|triggerManaCostReductionPct=18|触发扣蓝/主动|回基线|
|天雷导流魔杖 (v41_uniq_c1_arc_conductor)|triggerManaCostReductionPct=22|触发扣蓝/主动|回基线|
|双极调相星轨杖 (v41_uniq_c1_bipolar_staff)|chillBuildUpPct=25、manaTacticalFloorPct=10|寒冷累积/非冰、魔力底线/无保留|回基线|
|风暴鹰眼灵契冠 (v41_uniq_c1_griffon_diadem)|—|不涉及|回基线|
|霜烬交织秘铠 (v41_uniq_c1_frostfire_mantle)|—|不涉及|回基线|
|感电脉搏护手 (v41_uniq_c1_surge_gloves)|ailmentMagnitudePct=15|持续伤害/直伤|回基线|
|魔网涌流织带 (v41_uniq_c1_leyline_sash)|manaTacticalFloorPct=12|魔力底线/无保留|回基线|
|极光奇点圣徽 (v41_uniq_c1_tempest_talisman)|triggerManaCostReductionPct=15|触发扣蓝/主动|回基线|
|以太回响指环 (v41_uniq_c1_singularity_ring)|—|不涉及|回基线|
|白骨君王短杖 (v41_uniq_bone_sovereign)|—|不涉及|回基线|
|腐疫凋零骨匕 (v41_uniq_c2_plague_fang)|poisonFasterTickPct=28|毒跳/非毒|回基线|
|万骸圣骨秘典 (v41_uniq_c2_ossuary_codex)|—|不涉及|回基线|
|冥河守墓圆盾 (v41_uniq_c2_grave_aegis)|onBlockHealFlat=42|格挡回血/未格挡|回基线|
|巫妖永寂灵冠 (v41_uniq_c2_lich_crown)|—|不涉及|回基线|
|裹尸布冥铠 (v41_uniq_c2_shroud_of_ash)|—|不涉及|回基线|
|枯萎触须护手 (v41_uniq_c2_blight_grasps)|ailmentMagnitudePct=18、poisonFasterTickPct=18|持续伤害/直伤、毒跳/非毒|回基线|
|缚魂锁链腰带 (v41_uniq_c2_soulchain_belt)|—|不涉及|回基线|
|苍白契约圣戒 (v41_uniq_c2_pallid_signet)|—|不涉及|回基线|
|日冕天体仪 (v41_uniq_c3_solar_orrery)|heatGenEfficiencyPct=24、heatDissipationPct=20|建热/非热量、散热/冷态|回基线|
|天顶星轨长杖 (v41_uniq_c3_zenith_pillar)|heatDissipationPct=26、fieldAndConstructInc=0.34|散热/冷态、场与机关/直击|回基线|
|脉冲星辉短杖 (v41_uniq_c3_pulsar_wand)|fieldAndConstructInc=0.16|场与机关/直击|回基线|
|司辰日珥灵冠 (v41_uniq_c3_corona_astrolabe)|heatDissipationPct=18|散热/冷态|回基线|
|视界坍缩圣铠 (v41_uniq_c3_event_horizon_plate)|—|不涉及|回基线|
|星图测绘护手 (v41_uniq_c3_constellation_gloves)|fieldAndConstructInc=0.22|场与机关/直击|回基线|
|蚀日星环腰带 (v41_uniq_c3_eclipse_girdle)|heatGenEfficiencyPct=18、triggerManaCostReductionPct=14|建热/非热量、触发扣蓝/主动|回基线|
|天球摆锤护符 (v41_uniq_c3_astral_pendulum)|heatDissipationPct=15|散热/冷态|回基线|
|星云坍缩指环 (v41_uniq_c3_nebula_band)|projectileSpeedPct=18、fieldAndConstructInc=0.16|飞行/攻速、场与机关/直击|回基线|
|灰烬圣徒苦修甲 (v41_uniq_ashen_penance)|selfBurnDrainReductionPct=24|自燃/受击|回基线|
|嗜血断脉战斧 (v41_uniq_c4_bloodletter_axe)|ailmentMagnitudePct=26|持续伤害/直伤|回基线|
|裂岳泰坦重槌 (v41_uniq_c4_earthshaker_maul)|—|不涉及|回基线|
|血誓诸神巨剑 (v41_uniq_c4_ragnarok_blade)|—|不涉及|回基线|
|血荆棘苦修盾 (v41_uniq_c4_martyr_bastion)|onBlockHealFlat=36、selfBurnDrainReductionPct=15|格挡回血/未格挡、自燃/受击|回基线|
|狂战铁颚战盔 (v41_uniq_c4_ironjaw_helm)|—|不涉及|回基线|
|沸血断筋战手 (v41_uniq_c4_crimson_gauntlets)|ailmentMagnitudePct=16|持续伤害/直伤|回基线|
|不灭血誓重带 (v41_uniq_c4_undying_girdle)|selfBurnDrainReductionPct=18|自燃/受击|回基线|
|赤心战吼圣徽 (v41_uniq_c4_goreheart_collar)|—|不涉及|回基线|
|炽天圣咏权杖 (v41_uniq_c5_seraph_scepter)|—|不涉及|回基线|
|撒卡兰姆圣垒盾 (v41_uniq_c5_zakarum_herald)|onBlockHealFlat=48|格挡回血/未格挡|回基线|
|破晓圣裁幻刃 (v41_uniq_c5_dawnbreaker_sword)|—|不涉及|回基线|
|晨辉疾冲轻盾 (v41_uniq_c5_sunward_buckler)|onBlockHealFlat=18|格挡回血/未格挡|回基线|
|圣堂统帅皇冠 (v41_uniq_c5_archon_crown)|—|不涉及|回基线|
|圣殿骑士金甲 (v41_uniq_c5_templar_cuirass)|—|不涉及|回基线|
|执律圣印护手 (v41_uniq_c5_sanctified_grips)|—|不涉及|回基线|
|永誓圣光腰带 (v41_uniq_c5_covenant_belt)|onBlockHealFlat=26|格挡回血/未格挡|回基线|
|圣环誓约指环 (v41_uniq_c5_halo_signet)|—|不涉及|回基线|
|幽影裂魂凤爪 (v41_uniq_c6_bartuc_talon)|—|不涉及|回基线|
|流星破军武道靴 (v41_uniq_c6_meteor_greaves)|dodgeRecoveryPct=28|闪避恢复/概率|回基线|
|龙裔崩山重胫 (v41_uniq_c6_dragon_sabaton)|—|不涉及|回基线|
|蝮蛇影袭短匕 (v41_uniq_c6_viper_stiletto)|poisonFasterTickPct=20、fieldAndConstructInc=0.16|毒跳/非毒、场与机关/直击|回基线|
|寒鸦瞬影柳叶刀 (v41_uniq_c6_raven_knives)|projectileSpeedPct=24|飞行/攻速|回基线|
|夜幕无影轻铠 (v41_uniq_c6_shadowveil_garb)|triggerManaCostReductionPct=16、dodgeRecoveryPct=24|触发扣蓝/主动、闪避恢复/概率|回基线|
|机巧千刃护手 (v41_uniq_c6_clockwork_wraps)|fieldAndConstructInc=0.24|场与机关/直击|回基线|
|青莲聚气织带 (v41_uniq_c6_lotus_sash)|—|不涉及|回基线|
|永夜杀机护符 (v41_uniq_c6_nightfall_amulet)|dodgeRecoveryPct=18|闪避恢复/概率|回基线|
|朔风双子折返刃 (v41_uniq_gale_twin_axe)|ailmentMagnitudePct=24、projectileSpeedPct=28|持续伤害/直伤、飞行/攻速|回基线|
|星陨穿云神木弓 (v41_uniq_c7_starfall_bow)|chillBuildUpPct=22、projectileSpeedPct=30|寒冷累积/非冰、飞行/攻速|回基线|
|审判破城重弩 (v41_uniq_c7_siege_arbalest)|—|不涉及|回基线|
|双子掠影连弩 (v41_uniq_c7_gemini_handxbow)|projectileSpeedPct=20、fieldAndConstructInc=0.18|飞行/攻速、场与机关/直击|回基线|
|天羽追猎圣箭袋 (v41_uniq_c7_skybolt_quiver)|projectileSpeedPct=22|飞行/攻速|回基线|
|天罚贯雷战标 (v41_uniq_c7_thunder_javelin)|—|不涉及|回基线|
|踏风巡林轻靴 (v41_uniq_c7_windrunner_boots)|dodgeRecoveryPct=20|闪避恢复/概率|回基线|
|鹰眼破风战手 (v41_uniq_c7_hawkeye_gloves)|chillBuildUpPct=24|寒冷累积/非冰|回基线|
|远星追猎指环 (v41_uniq_c7_horizon_ring)|triggerManaCostReductionPct=18、projectileSpeedPct=18|触发扣蓝/主动、飞行/攻速|回基线|
|万兽共生灵木冠 (v41_uniq_wild_symbiosis)|—|不涉及|回基线|
|荒原狼王图腾铠 (v41_uniq_c8_alpha_pelt)|—|不涉及|回基线|
|撕裂兽魂护手 (v41_uniq_c8_feral_claws_gloves)|ailmentMagnitudePct=20|持续伤害/直伤|回基线|
|世界树风雷长杖 (v41_uniq_c8_worldtree_staff)|chillBuildUpPct=20、fieldAndConstructInc=0.26|寒冷累积/非冰、场与机关/直击|回基线|
|翠林生机法杖 (v41_uniq_c8_grove_wand)|—|不涉及|回基线|
|荆棘古木塔盾 (v41_uniq_c8_thornbark_shield)|onBlockHealFlat=32|格挡回血/未格挡|回基线|
|远古兽神圣徽 (v41_uniq_c8_primal_talisman)|—|不涉及|回基线|
|地脉盘根腰带 (v41_uniq_c8_earthen_girdle)|—|不涉及|回基线|
|月牙猎群指环 (v41_uniq_c8_moonfang_ring)|—|不涉及|回基线|
|星弧导魔阔剑 (v41_uniq_c1_arcblade_broadsword)|—|不涉及|回基线|
|鸦爪炽焰猎弓 (v41_uniq_c1_ravenclaw_bow)|—|不涉及|回基线|
|冥骨敕令权杖 (v41_uniq_c2_ossuary_scepter)|—|不涉及|回基线|
|腐毒冥渊巨弩 (v41_uniq_c2_pus_spitter_arbalest)|poisonFasterTickPct=26|毒跳/非毒|回基线|
|坠星引力投枪 (v41_uniq_c3_starlance_javelin)|fieldAndConstructInc=0.16|场与机关/直击|回基线|
|彗尾星轨箭匣 (v41_uniq_c3_comet_quiver)|heatDissipationPct=16|散热/冷态|回基线|
|血誓破阵长戟 (v41_uniq_c4_battlebranch_halberd)|—|不涉及|回基线|
|断岳赤血重剑 (v41_uniq_c4_crimson_cleaver_gs)|ailmentMagnitudePct=20|持续伤害/直伤|回基线|
|神罚破界战斧 (v41_uniq_c5_seraph_cleaver_axe)|—|不涉及|回基线|
|圣铁碎颅重靴 (v41_uniq_c5_goblin_iron_boots)|—|不涉及|回基线|
|影牙连袭战爪 (v41_uniq_c6_shadowfang_claw)|—|不涉及|回基线|
|裂空瞬狱飞刀 (v41_uniq_c6_warshrike_knife)|projectileSpeedPct=30|飞行/攻速|回基线|
|灾厄猎星手弩 (v41_uniq_c7_eclipse_handxbow)|—|不涉及|回基线|
|追风撕裂飞斧 (v41_uniq_c7_scalper_throw_axe)|ailmentMagnitudePct=18、projectileSpeedPct=20|持续伤害/直伤、飞行/攻速|回基线|
|荒古盗墓苍穹戟 (v41_uniq_c8_tomb_reaver_halberd)|—|不涉及|回基线|
|碎骨震地战槌 (v41_uniq_c8_bonesnap_maul)|—|不涉及|回基线|
|雷织灵契冠 (v41_set_1A_helm)|—|不涉及|回基线|
|雷织导流手 (v41_set_1A_gloves)|triggerManaCostReductionPct=10|触发扣蓝/主动|回基线|
|雷织脉冲带 (v41_set_1A_belt)|—|不涉及|回基线|
|霜烬调相法球 (v41_set_1B_focus)|chillBuildUpPct=16|寒冷累积/非冰|回基线|
|霜烬星纹圣铠 (v41_set_1B_armor)|—|不涉及|回基线|
|霜烬均衡圣徽 (v41_set_1B_amulet)|—|不涉及|回基线|
|冥军统帅骨冠 (v41_set_2A_helm)|—|不涉及|回基线|
|冥军骸骨胸甲 (v41_set_2A_armor)|—|不涉及|回基线|
|冥军魂印重带 (v41_set_2A_belt)|—|不涉及|回基线|
|腐骨瘟疫秘典 (v41_set_2B_focus)|poisonFasterTickPct=14|毒跳/非毒|回基线|
|腐骨蚀魂护手 (v41_set_2B_gloves)|ailmentMagnitudePct=14|持续伤害/直伤|回基线|
|腐骨冥契项链 (v41_set_2B_amulet)|—|不涉及|回基线|
|曜变日冕灵冠 (v41_set_3A_helm)|heatGenEfficiencyPct=14|建热/非热量|回基线|
|曜变星炉秘铠 (v41_set_3A_armor)|heatDissipationPct=14|散热/冷态|回基线|
|曜变黄道织带 (v41_set_3A_belt)|—|不涉及|回基线|
|星轨测绘灵冠 (v41_set_3B_helm)|fieldAndConstructInc=0.12|场与机关/直击|回基线|
|星轨布阵护手 (v41_set_3B_gloves)|—|不涉及|回基线|
|星轨罗盘项链 (v41_set_3B_amulet)|fieldAndConstructInc=0.12|场与机关/直击|回基线|
|赤潮狂战头盔 (v41_set_4A_helm)|—|不涉及|回基线|
|赤潮裂脉战手 (v41_set_4A_gloves)|ailmentMagnitudePct=14|持续伤害/直伤|回基线|
|赤潮饮血重带 (v41_set_4A_belt)|—|不涉及|回基线|
|烬誓荆棘铁盔 (v41_set_4B_helm)|—|不涉及|回基线|
|烬誓烙印胸甲 (v41_set_4B_armor)|selfBurnDrainReductionPct=16|自燃/受击|回基线|
|烬誓圣血护符 (v41_set_4B_amulet)|—|不涉及|回基线|
|碎岳统帅战盔 (v41_set_4C_helm)|—|不涉及|回基线|
|碎岳黑曜圣铠 (v41_set_4C_armor)|—|不涉及|回基线|
|碎岳磐石腰带 (v41_set_4C_belt)|—|不涉及|回基线|
|晨曦圣咏战盔 (v41_set_5A_helm)|—|不涉及|回基线|
|晨曦礼赞铠甲 (v41_set_5A_armor)|—|不涉及|回基线|
|晨曦圣约徽章 (v41_set_5A_amulet)|—|不涉及|回基线|
|圣垒大教堂塔盾 (v41_set_cathedral_shield)|onBlockHealFlat=20|格挡回血/未格挡|回基线|
|圣垒执盾护手 (v41_set_cathedral_gloves)|—|不涉及|回基线|
|圣垒守御重带 (v41_set_cathedral_belt)|—|不涉及|回基线|
|夜梭匿影头冠 (v41_set_6A_helm)|—|不涉及|回基线|
|夜梭千丝护手 (v41_set_6A_gloves)|fieldAndConstructInc=0.14|场与机关/直击|回基线|
|夜梭无声徽记 (v41_set_6A_amulet)|poisonFasterTickPct=14|毒跳/非毒|回基线|
|涅槃流火战衣 (v41_set_6B_armor)|dodgeRecoveryPct=18|闪避恢复/概率|回基线|
|涅槃聚气战手 (v41_set_6B_gloves)|—|不涉及|回基线|
|涅槃璇玑腰带 (v41_set_6B_belt)|—|不涉及|回基线|
|苍穹鹰眼灵冠 (v41_set_7A_helm)|projectileSpeedPct=16|飞行/攻速|回基线|
|苍穹挽弓战手 (v41_set_7A_gloves)|—|不涉及|回基线|
|苍穹羽弦腰带 (v41_set_7A_belt)|—|不涉及|回基线|
|朔风猎影胸甲 (v41_set_7B_armor)|projectileSpeedPct=16|飞行/攻速|回基线|
|朔风挂刃腰带 (v41_set_7B_belt)|ailmentMagnitudePct=14|持续伤害/直伤|回基线|
|朔风羽翎圣徽 (v41_set_7B_amulet)|—|不涉及|回基线|
|苍林呼风灵冠 (v41_set_8A_helm)|fieldAndConstructInc=0.14|场与机关/直击|回基线|
|苍林盘根胸甲 (v41_set_8A_armor)|—|不涉及|回基线|
|苍林雷种护符 (v41_set_8A_amulet)|—|不涉及|回基线|
|血月狼首灵冠 (v41_set_8B_helm)|—|不涉及|回基线|
|血月裂骨护手 (v41_set_8B_gloves)|—|不涉及|回基线|
|血月兽筋腰带 (v41_set_8B_belt)|—|不涉及|回基线|
|万兽王冠 (v41_set_8C_helm)|—|不涉及|回基线|
|万兽图腾木盾 (v41_set_8C_shield)|onBlockHealFlat=24|格挡回血/未格挡|回基线|
|万兽呼唤圣徽 (v41_set_8C_amulet)|—|不涉及|回基线|
|特绿·雷脊执政官短杖 (v41_mi_1A_stormspire_wand)|triggerManaCostReductionPct=14|触发扣蓝/主动|回基线|
|特绿·霜焰双生聚能球 (v41_mi_1B_rimefire_orb)|chillBuildUpPct=18|寒冷累积/非冰|回基线|
|特绿·墓王诏令骸骨杖 (v41_mi_2A_cryptlord_wand)|—|不涉及|回基线|
|特绿·腐沼毒牙骨匕 (v41_mi_2B_mirefang_dagger)|poisonFasterTickPct=20|毒跳/非毒|回基线|
|特绿·日珥熔核星轨杖 (v41_mi_3A_helios_staff)|heatGenEfficiencyPct=18、heatDissipationPct=16|建热/非热量、散热/冷态|回基线|
|特绿·天体仪先知冠 (v41_mi_3B_orrery_crown)|fieldAndConstructInc=0.18|场与机关/直击|回基线|
|特绿·渴血断界斧 (v41_mi_crimson_cleaver)|ailmentMagnitudePct=20|持续伤害/直伤|回基线|
|特绿·苦修烙印纹章盾 (v41_mi_4B_penitent_targe)|onBlockHealFlat=26、selfBurnDrainReductionPct=16|格挡回血/未格挡、自燃/受击|回基线|
|特绿·崩山巨神战槌 (v41_mi_4C_colossus_maul)|—|不涉及|回基线|
|特绿·圣咏大主教权杖 (v41_mi_5A_cantor_scepter)|—|不涉及|回基线|
|特绿·不破圣城重塔盾 (v41_mi_5B_aegis_bulwark)|onBlockHealFlat=34|格挡回血/未格挡|回基线|
|特绿·影织机关战爪 (v41_mi_6A_nightblade_claw)|fieldAndConstructInc=0.16|场与机关/直击|回基线|
|特绿·涅槃陨铁战靴 (v41_mi_phoenix_greaves)|—|不涉及|回基线|
|特绿·疾鹰裂风长弓 (v41_mi_7A_hawkwind_bow)|projectileSpeedPct=22|飞行/攻速|回基线|
|特绿·旋风折返飞斧 (v41_mi_7B_cyclone_hatchet)|projectileSpeedPct=20|飞行/攻速|回基线|
|特绿·雷根古树长杖 (v41_mi_8A_stormroot_club)|fieldAndConstructInc=0.18|场与机关/直击|回基线|
|特绿·苍狼嗜血兽骨冠 (v41_mi_8B_werewolf_crest)|—|不涉及|回基线|
|特绿·荒野群灵护符 (v41_mi_8C_totem_amulet)|—|不涉及|回基线|
|雷织天穹三件套 ×2|triggerManaCostReductionPct=10|触发扣蓝/主动|回基线|
|雷织天穹三件套 ×3|triggerManaCostReductionPct=25|触发扣蓝/主动|回基线|
|霜烬调相三件套 ×2|chillBuildUpPct=16、manaTacticalFloorPct=10|寒冷累积/非冰、魔力底线/无保留|回基线|
|霜烬调相三件套 ×3|chillBuildUpPct=16、manaTacticalFloorPct=10|寒冷累积/非冰、魔力底线/无保留|回基线|
|冥军统御三件套 ×2|—|不涉及|回基线|
|冥军统御三件套 ×3|—|不涉及|回基线|
|腐骨凋零三件套 ×2|ailmentMagnitudePct=14、poisonFasterTickPct=14|持续伤害/直伤、毒跳/非毒|回基线|
|腐骨凋零三件套 ×3|ailmentMagnitudePct=14、poisonFasterTickPct=36|持续伤害/直伤、毒跳/非毒|回基线|
|曜变司辰三件套 ×2|heatGenEfficiencyPct=14、heatDissipationPct=32|建热/非热量、散热/冷态|回基线|
|曜变司辰三件套 ×3|heatGenEfficiencyPct=36、heatDissipationPct=32|建热/非热量、散热/冷态|回基线|
|星轨阵列三件套 ×2|fieldAndConstructInc=0.12|场与机关/直击|回基线|
|星轨阵列三件套 ×3|fieldAndConstructInc=0.48|场与机关/直击|回基线|
|赤潮断脉三件套 ×2|ailmentMagnitudePct=14|持续伤害/直伤|回基线|
|赤潮断脉三件套 ×3|ailmentMagnitudePct=36|持续伤害/直伤|回基线|
|烬誓苦修三件套 ×2|selfBurnDrainReductionPct=34|自燃/受击|回基线|
|烬誓苦修三件套 ×3|onBlockHealFlat=30、selfBurnDrainReductionPct=34|格挡回血/未格挡、自燃/受击|回基线|
|碎岳重装三件套 ×2|—|不涉及|回基线|
|碎岳重装三件套 ×3|—|不涉及|回基线|
|晨曦圣咏三件套 ×2|—|不涉及|回基线|
|晨曦圣咏三件套 ×3|—|不涉及|回基线|
|圣垒大教堂三件套 ×2|onBlockHealFlat=48|格挡回血/未格挡|回基线|
|圣垒大教堂三件套 ×3|onBlockHealFlat=48|格挡回血/未格挡|回基线|
|夜梭影机关三件套 ×2|fieldAndConstructInc=0.14|场与机关/直击|回基线|
|夜梭影机关三件套 ×3|poisonFasterTickPct=14、fieldAndConstructInc=0.36|毒跳/非毒、场与机关/直击|回基线|
|涅槃武道三件套 ×2|dodgeRecoveryPct=38|闪避恢复/概率|回基线|
|涅槃武道三件套 ×3|dodgeRecoveryPct=38|闪避恢复/概率|回基线|
|苍穹猎隼三件套 ×2|projectileSpeedPct=36|飞行/攻速|回基线|
|苍穹猎隼三件套 ×3|chillBuildUpPct=20、projectileSpeedPct=36|寒冷累积/非冰、飞行/攻速|回基线|
|朔风回旋三件套 ×2|ailmentMagnitudePct=29、projectileSpeedPct=34|持续伤害/直伤、飞行/攻速|回基线|
|朔风回旋三件套 ×3|triggerManaCostReductionPct=15、ailmentMagnitudePct=29、projectileSpeedPct=34|触发扣蓝/主动、持续伤害/直伤、飞行/攻速|回基线|
|苍林雷暴三件套 ×2|fieldAndConstructInc=0.14|场与机关/直击|回基线|
|苍林雷暴三件套 ×3|fieldAndConstructInc=0.38|场与机关/直击|回基线|
|血月狂爪三件套 ×2|—|不涉及|回基线|
|血月狂爪三件套 ×3|—|不涉及|回基线|
|万兽古契三件套 ×2|onBlockHealFlat=24|格挡回血/未格挡|回基线|
|万兽古契三件套 ×3|onBlockHealFlat=24|格挡回血/未格挡|回基线|
|gem_ruby_g1 / S_caster|heatGenEfficiencyPct=2.8|建热/非热量|回基线|
|gem_ruby_g1 / B_shield|onBlockHealFlat=8|格挡回血/未格挡|回基线|
|gem_ruby_g1 / K_boot|ailmentMagnitudePct=4.2|持续伤害/直伤|回基线|
|gem_ruby_g2 / S_caster|heatGenEfficiencyPct=4.8|建热/非热量|回基线|
|gem_ruby_g2 / B_shield|onBlockHealFlat=14|格挡回血/未格挡|回基线|
|gem_ruby_g2 / K_boot|ailmentMagnitudePct=7.2|持续伤害/直伤|回基线|
|gem_ruby_g3 / S_caster|heatGenEfficiencyPct=6.4|建热/非热量|回基线|
|gem_ruby_g3 / B_shield|onBlockHealFlat=19|格挡回血/未格挡|回基线|
|gem_ruby_g3 / K_boot|ailmentMagnitudePct=9.6|持续伤害/直伤|回基线|
|gem_ruby_g4 / S_caster|heatGenEfficiencyPct=8|建热/非热量|回基线|
|gem_ruby_g4 / B_shield|onBlockHealFlat=24|格挡回血/未格挡|回基线|
|gem_ruby_g4 / K_boot|ailmentMagnitudePct=12|持续伤害/直伤|回基线|
|gem_sapphire_g1 / K_boot|chillBuildUpPct=5.25|寒冷累积/非冰|回基线|
|gem_sapphire_g2 / K_boot|chillBuildUpPct=9|寒冷累积/非冰|回基线|
|gem_sapphire_g3 / K_boot|chillBuildUpPct=12|寒冷累积/非冰|回基线|
|gem_sapphire_g4 / K_boot|chillBuildUpPct=15|寒冷累积/非冰|回基线|
|gem_topaz_g1 / S_caster|triggerManaCostReductionPct=3.5|触发扣蓝/主动|回基线|
|gem_topaz_g1 / K_boot|dodgeRecoveryPct=2.8|闪避恢复/概率|回基线|
|gem_topaz_g2 / S_caster|triggerManaCostReductionPct=6|触发扣蓝/主动|回基线|
|gem_topaz_g2 / K_boot|dodgeRecoveryPct=4.8|闪避恢复/概率|回基线|
|gem_topaz_g3 / S_caster|triggerManaCostReductionPct=8|触发扣蓝/主动|回基线|
|gem_topaz_g3 / K_boot|dodgeRecoveryPct=6.4|闪避恢复/概率|回基线|
|gem_topaz_g4 / S_caster|triggerManaCostReductionPct=10|触发扣蓝/主动|回基线|
|gem_topaz_g4 / K_boot|dodgeRecoveryPct=8|闪避恢复/概率|回基线|
|gem_emerald_g1 / S_caster|poisonFasterTickPct=5.6、projectileSpeedPct=2.8|毒跳/非毒、飞行/攻速|回基线|
|gem_emerald_g2 / S_caster|poisonFasterTickPct=9.6、projectileSpeedPct=4.8|毒跳/非毒、飞行/攻速|回基线|
|gem_emerald_g3 / S_caster|poisonFasterTickPct=12.8、projectileSpeedPct=6.4|毒跳/非毒、飞行/攻速|回基线|
|gem_emerald_g4 / S_caster|poisonFasterTickPct=16、projectileSpeedPct=8|毒跳/非毒、飞行/攻速|回基线|
|gem_amethyst_g1 / S_caster|heatDissipationPct=3.5|散热/冷态|回基线|
|gem_amethyst_g2 / S_caster|heatDissipationPct=6|散热/冷态|回基线|
|gem_amethyst_g3 / S_caster|heatDissipationPct=8|散热/冷态|回基线|
|gem_amethyst_g4 / S_caster|heatDissipationPct=10|散热/冷态|回基线|
|gem_bonestone_g1 / S_caster|fieldAndConstructInc=0.049|场与机关/直击|回基线|
|gem_bonestone_g1 / K_boot|ailmentMagnitudePct=4.2|持续伤害/直伤|回基线|
|gem_bonestone_g2 / S_caster|fieldAndConstructInc=0.084|场与机关/直击|回基线|
|gem_bonestone_g2 / K_boot|ailmentMagnitudePct=7.2|持续伤害/直伤|回基线|
|gem_bonestone_g3 / S_caster|fieldAndConstructInc=0.112|场与机关/直击|回基线|
|gem_bonestone_g3 / K_boot|ailmentMagnitudePct=9.6|持续伤害/直伤|回基线|
|gem_bonestone_g4 / S_caster|fieldAndConstructInc=0.14|场与机关/直击|回基线|
|gem_bonestone_g4 / K_boot|ailmentMagnitudePct=12|持续伤害/直伤|回基线|
|R06 / S_caster|poisonFasterTickPct=10|毒跳/非毒|回基线|
|R07 / S_caster|heatGenEfficiencyPct=8|建热/非热量|回基线|
|R08 / K_boot|dodgeRecoveryPct=8|闪避恢复/概率|回基线|
|R11 / S_caster|heatDissipationPct=12|散热/冷态|回基线|
|R13 / S_caster|projectileSpeedPct=12|飞行/攻速|回基线|
|R14 / S_caster|fieldAndConstructInc=0.14|场与机关/直击|回基线|
|v41_rw_a1_oath_edge|—|不涉及|回基线|
|v41_rw_a2_steel_tempo|—|不涉及|回基线|
|v41_rw_a3_venom_fang|—|不涉及|回基线|
|v41_rw_a4_blood_echo|ailmentMagnitudePct=18|持续伤害/直伤|回基线|
|v41_rw_a5_sanctum_zeal|—|不涉及|回基线|
|v41_rw_a6_phoenix_talon|—|不涉及|回基线|
|v41_rw_a7_earthshatter_era|—|不涉及|回基线|
|v41_rw_b1_twin_gale|—|不涉及|回基线|
|v41_rw_b2_ratchet_spark|—|不涉及|回基线|
|v41_rw_b3_frost_chord|chillBuildUpPct=20、projectileSpeedPct=18|寒冷累积/非冰、飞行/攻速|回基线|
|v41_rw_b4_gemini_star|—|不涉及|回基线|
|v41_rw_b5_skyfeather_verdict|—|不涉及|回基线|
|v41_rw_c1_swift_pinion|projectileSpeedPct=12|飞行/攻速|回基线|
|v41_rw_c2_gale_return|—|不涉及|回基线|
|v41_rw_c3_shadow_volley|—|不涉及|回基线|
|v41_rw_c4_thunder_sky|—|不涉及|回基线|
|v41_rw_d1_starlight_novice|—|不涉及|回基线|
|v41_rw_d2_bone_covenant|—|不涉及|回基线|
|v41_rw_d3_prism_conduit|—|不涉及|回基线|
|v41_rw_d4_tempest_spire|—|不涉及|回基线|
|v41_rw_d5_verdant_choir|—|不涉及|回基线|
|v41_rw_d6_event_horizon|heatDissipationPct=20|散热/冷态|回基线|
|v41_rw_e1_rhythm_bulwark|—|不涉及|回基线|
|v41_rw_e2_splendor_crest|—|不涉及|回基线|
|v41_rw_e3_bastion_quake|—|不涉及|回基线|
|v41_rw_e4_sanctuary_ward|—|不涉及|回基线|
|v41_rw_e5_exile_aegis|—|不涉及|回基线|
|v41_rw_f1_gale_stride|—|不涉及|回基线|
|v41_rw_f2_iron_breaker|—|不涉及|回基线|
|v41_rw_f3_phoenix_greaves|—|不涉及|回基线|
|v41_rw_f4_void_dancer|—|不涉及|回基线|
|v41_rw_g1_stealth_ember|—|不涉及|回基线|
|v41_rw_g2_lore_coronet|—|不涉及|回基线|
|v41_rw_g3_wild_beastheart|—|不涉及|回基线|
|v41_rw_g4_fortitude_bastion|—|不涉及|回基线|
|v41_rw_g5_cinder_penance|—|不涉及|回基线|
|v41_facet_prism_phys|—|不涉及|回基线|
|v41_facet_prism_fire|—|不涉及|回基线|
|v41_facet_prism_cold|—|不涉及|回基线|
|v41_facet_prism_light|—|不涉及|回基线|
|v41_facet_prism_poison|—|不涉及|回基线|
|v41_facet_prism_magic|—|不涉及|回基线|
|v41_facet_loop_mana_floor|manaTacticalFloorPct=15|魔力底线/无保留|回基线|
|v41_facet_loop_ashen_burden|selfBurnDrainReductionPct=20|自燃/受击|回基线|
|v41_facet_loop_return_focus|projectileSpeedPct=12|飞行/攻速|回基线|
|v41_facet_loop_sentry_volley|fieldAndConstructInc=0.15|场与机关/直击|回基线|
|v41_facet_loop_beast_revival|—|不涉及|回基线|
|v41_facet_loop_corpse_ember|—|不涉及|回基线|
|v41_facet_loop_heat_vent|heatDissipationPct=15|散热/冷态|回基线|
|v41_facet_loop_orb_retain|—|不涉及|回基线|
|v41_facet_loop_aura_oath|—|不涉及|回基线|
|v41_facet_loop_blood_ward|—|不涉及|回基线|
|v41_facet_loop_claw_fervor|—|不涉及|回基线|
|v41_facet_loop_crossbow_reload|—|不涉及|回基线|
