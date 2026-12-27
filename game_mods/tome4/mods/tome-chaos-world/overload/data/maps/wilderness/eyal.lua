-- Procedural World of Eyal (fully connected, level-curve-ordered)
-- Overloads data/maps/wilderness/eyal.lua

defineTile('~', "SEA_EYAL")
defineTile('-', "RIVER")
defineTile('*', "LAKE_NUR")
defineTile(')', "SEA_SASH")
defineTile('(', "LAKE")
defineTile('westreach-lake', "LAKE_WESTREACH")
defineTile('irondeep-lake', "LAKE_IRONDEEP")
defineTile('spellmurk-lake', "LAKE_SPELLMURK")

defineTile('q', "VOLCANIC_MOUNTAIN")
defineTile('^', "MOUNTAIN")
defineTile('m', "DAIKARA_MOUNTAIN")
defineTile('#', "IRONTHRONE_MOUNTAIN")
defineTile('w', "GOLDEN_MOUNTAIN")

defineTile('p', "OASIS")
defineTile('t', "COLD_FOREST")
defineTile('_', "BURNT_FOREST")
defineTile('T', "FOREST")
defineTile('P', "PINE_FOREST")
defineTile('v', "OLD_FOREST")
defineTile('e', "ELVENWOOD_SNOW")
defineTile('E', "ELVENWOOD_GREEN")
defineTile('.', "PLAINS")
defineTile('|', "DESERT")
defineTile('"', "POLAR_CAP")
defineTile('=', "FROZEN_SEA")
defineTile('{', "CHARRED_SCAR")
defineTile('!', "LOW_HILLS")
defineTile('h', "LOW_HILLS")
defineTile('&', "CULTIVATION")
defineTile('j', "JUNGLE_FOREST")
defineTile('k', "JUNGLE_PLAINS")

defineTile('kor-pul', "KOR_PUL")
defineTile('trollmire', "TROLLMIRE")
defineTile('maze', "MAZE")
defineTile('old-forest', "OLD_FOREST_ZONE")
defineTile('sandworm', "SANDWORM_LAIR")
defineTile('dreadfell', "DREADFELL")
defineTile('daikara', "DAIKARA_ZONE")
defineTile('charred-scar', "CHARRED_SCAR_VOLCANO")
defineTile('halfling-ruins', "HALFLING_RUINS")
defineTile('scintillating-caves', "SCINTILLATING_CAVES")
defineTile('rhaloren-camp', "RHALOREN_CAMP")
defineTile('norgos-lair', "NORGOS_LAIR")
defineTile('heart-gloom', "HEART_GLOOM")

defineTile('derth', "TOWN_DERTH")
defineTile('last-hope', "TOWN_LAST_HOPE")
defineTile('shatur', "TOWN_SHATUR")
defineTile('elvala', "TOWN_ELVALA")
if game and game.player and game.player:knowTalent(game.player.T_TELEPORT_ANGOLWEN) then
	defineTile('angolwen', "TOWN_ANGOLWEN")
	defineTile('angolwen-teleport', "TOWN_ANGOLWEN_PORTAL")
else
	quickEntity('angolwen', '^')
	quickEntity('angolwen-teleport', '.')
end
defineTile('zigur', "TOWN_ZIGUR")
if game and game.player and game.player:attr("can_see_iron_council") then
	defineTile('iron-council', "TOWN_IRON_COUNCIL")
else
	quickEntity('iron-council', '#')
end
defineTile('gates-of-morning', "TOWN_GATES_OF_MORNING")
defineTile('high-peak', "MOUNTAIN")
defineTile('unremarkable-cave', "UNREMARKABLE_CAVE")
defineTile('irkkk', "TOWN_IRKKK")
defineTile('ritch-tunnels', "RITCH_TUNNELS")
defineTile('murgol-lair', "MURGOL_LAIR")
defineTile('rel-tunnel', "REL_TUNNEL")

local W, H = 170, 100

-- Deterministic smooth 2D value noise seeded per new world
local seed = (rng and rng.range) and rng.range(1, 1000000) or math.random(1, 1000000)
local function hash2(ix, iy, salt)
	local n = (ix * 374761 + iy * 668265 + seed + salt * 144269) % 1048573
	if n < 0 then n = n + 1048573 end
	n = (n * 12741 + 99991) % 1048573
	return (n % 100000) / 100000.0
end

local function smoothstep(t) return t * t * (3.0 - 2.0 * t) end

local function vnoise(x, y, scale, salt)
	local fx = x / scale
	local fy = y / scale
	local ix = math.floor(fx)
	local iy = math.floor(fy)
	local tx = smoothstep(fx - ix)
	local ty = smoothstep(fy - iy)
	local v00 = hash2(ix, iy, salt)
	local v10 = hash2(ix + 1, iy, salt)
	local v01 = hash2(ix, iy + 1, salt)
	local v11 = hash2(ix + 1, iy + 1, salt)
	local a = v00 + (v10 - v00) * tx
	local b = v01 + (v11 - v01) * tx
	return a + (b - a) * ty
end

local function fbm(x, y, base_scale, salt)
	return 0.55 * vnoise(x, y, base_scale, salt)
	     + 0.30 * vnoise(x, y, base_scale * 0.5, salt + 17)
	     + 0.15 * vnoise(x, y, base_scale * 0.25, salt + 31)
end

-- Initialize grid with sea
local grid = {}
for y = 1, H do
	grid[y] = {}
	for x = 1, W do
		grid[y][x] = "~"
	end
end

local BLOCKED = {
	["~"] = true, ["="] = true, [")"] = true, ["("] = true, ["*"] = true,
	["^"] = true, ["m"] = true, ["#"] = true, ["w"] = true, ["q"] = true,
	["-"] = true,
}

local function is_walkable(x, y)
	if x < 2 or x > W - 1 or y < 2 or y > H - 1 then return false end
	return not BLOCKED[grid[y][x]]
end

-- Helper to generate a single organic continent in box [x1..x2, y1..y2]
-- Returns largest connected walkable component as { {x,y}, ... } and lookup set
local function generate_continent(x1, y1, x2, y2, salt, biome_fn, mountain_thresh, fill_sea_tile)
	fill_sea_tile = fill_sea_tile or "~"
	local cx = (x1 + x2) * 0.5
	local cy = (y1 + y2) * 0.5
	local rx = (x2 - x1) * 0.48
	local ry = (y2 - y1) * 0.48

	-- Randomize oval tilt/lobe slightly per run
	local lobe_x = cx + (hash2(1, 2, salt) - 0.5) * rx * 0.35
	local lobe_y = cy + (hash2(3, 4, salt) - 0.5) * ry * 0.35

	for y = y1, y2 do
		for x = x1, x2 do
			local dx = (x - cx) / rx
			local dy = (y - cy) / ry
			local d1 = math.sqrt(dx * dx + dy * dy)
			local dx2 = (x - lobe_x) / (rx * 0.85)
			local dy2 = (y - lobe_y) / (ry * 0.85)
			local d2 = math.sqrt(dx2 * dx2 + dy2 * dy2)
			local dist = math.min(d1, d2 * 1.05)

			local elev = fbm(x, y, 12.0, salt) - dist * 0.62 + 0.16
			if elev > 0.0 then
				local moist = fbm(x, y, 14.0, salt + 101)
				local ridge = fbm(x, y, 6.5, salt + 211)
				if ridge > mountain_thresh and dist < 0.88 then
					grid[y][x] = biome_fn(x, y, elev, moist, true)
				else
					grid[y][x] = biome_fn(x, y, elev, moist, false)
				end
			else
				grid[y][x] = fill_sea_tile
			end
		end
	end

	-- Guarantee 100% connectivity: find largest BFS component of walkable tiles
	local visited = {}
	local best_comp = {}
	local dirs = { {1,0}, {-1,0}, {0,1}, {0,-1}, {1,1}, {1,-1}, {-1,1}, {-1,-1} }

	for y = y1, y2 do
		for x = x1, x2 do
			local key = y * 256 + x
			if not visited[key] and is_walkable(x, y) then
				local comp = {}
				local q = { {x, y} }
				visited[key] = true
				local head = 1
				while head <= #q do
					local cur = q[head]
					head = head + 1
					comp[#comp + 1] = cur
					for _, d in ipairs(dirs) do
						local nx, ny = cur[1] + d[1], cur[2] + d[2]
						if nx >= x1 and nx <= x2 and ny >= y1 and ny <= y2 then
							local nk = ny * 256 + nx
							if not visited[nk] and is_walkable(nx, ny) then
								visited[nk] = true
								q[#q + 1] = {nx, ny}
							end
						end
					end
				end
				if #comp > #best_comp then
					best_comp = comp
				end
			end
		end
	end

	-- Guarantee non-empty walkable core so small islands can NEVER fail on any seed
	if #best_comp < 16 then
		local icx = math.floor(cx)
		local icy = math.floor(cy)
		best_comp = {}
		for dy = -2, 2 do
			for dx = -2, 2 do
				local nx, ny = icx + dx, icy + dy
				if nx >= x1 and nx <= x2 and ny >= y1 and ny <= y2 then
					grid[ny][nx] = biome_fn(nx, ny, 0.25, 0.4, false)
					if BLOCKED[grid[ny][nx]] then grid[ny][nx] = "." end
					best_comp[#best_comp + 1] = {nx, ny}
				end
			end
		end
	end

	-- Flood any disconnected walkable pockets into mountains/sea so ZERO dead zones exist
	local in_best = {}
	for _, p in ipairs(best_comp) do
		in_best[p[2] * 256 + p[1]] = true
	end
	for y = y1, y2 do
		for x = x1, x2 do
			if is_walkable(x, y) and not in_best[y * 256 + x] then
				-- Turn unreachable interior pocket into mountain (or sea if near border)
				if x <= x1 + 2 or x >= x2 - 2 or y <= y1 + 2 or y >= y2 - 2 then
					grid[y][x] = fill_sea_tile
				else
					grid[y][x] = "^"
				end
			end
		end
	end

	return best_comp, in_best
end

-- Compute BFS walking distances from (sx, sy) across a continent's walkable tiles
local function compute_bfs_distances(sx, sy, in_comp)
	local dist = {}
	local q = { {sx, sy} }
	local skey = sy * 256 + sx
	dist[skey] = 0
	local max_d = 1
	local head = 1
	local dirs = { {1,0}, {-1,0}, {0,1}, {0,-1}, {1,1}, {1,-1}, {-1,1}, {-1,-1} }
	while head <= #q do
		local cur = q[head]
		head = head + 1
		local cd = dist[cur[2] * 256 + cur[1]]
		if cd > max_d then max_d = cd end
		for _, d in ipairs(dirs) do
			local nx, ny = cur[1] + d[1], cur[2] + d[2]
			local nk = ny * 256 + nx
			if in_comp[nk] and not dist[nk] then
				dist[nk] = cd + 1
				q[#q + 1] = {nx, ny}
			end
		end
	end
	return dist, max_d
end

-- 1. Generate Maj'Eyal (West Continent)
local maj_comp, maj_set = generate_continent(3, 3, 82, 54, 11, function(x, y, elev, moist, is_mtn)
	if is_mtn then
		if y < 18 then return "m" end
		if x > 58 then return "#" end
		return "^"
	end
	if y < 12 and moist < 0.45 then return "t" end
	if moist > 0.66 then return (y > 32) and "v" or "T" end
	if moist > 0.54 then return (y < 24) and "P" or "E" end
	if moist < 0.27 and y > 24 then return "|" end
	if elev > 0.34 then return "!" end
	return "."
end, 0.72, "~")

-- 2. Generate Island of Rel (South-West, Yeek start)
local rel_comp, rel_set = generate_continent(16, 58, 38, 70, 37, function(x, y, elev, moist, is_mtn)
	if is_mtn then return "^" end
	if moist > 0.55 then return "j" end
	return "k"
end, 0.80, "~")

-- 3. Generate Charred Scar (South-Central volcanic island)
local scar_comp, scar_set = generate_continent(48, 59, 64, 71, 59, function(x, y, elev, moist, is_mtn)
	if is_mtn then return "q" end
	return "{"
end, 0.78, "~")

-- 4. Generate Far East (East Continent)
local fe_comp, fe_set = generate_continent(112, 4, 167, 64, 83, function(x, y, elev, moist, is_mtn)
	if is_mtn then
		if y < 20 then return "w" end
		return "^"
	end
	if y > 44 and moist < 0.42 then return "|" end
	if moist > 0.62 then return "j" end
	if moist > 0.48 then return "T" end
	if elev > 0.35 then return "!" end
	return "."
end, 0.73, "~")

-- 5. Decorative Tar'Eyal (South landmass, blocked for fortress like vanilla)
generate_continent(10, 76, 74, 95, 131, function(x, y, elev, moist, is_mtn)
	if is_mtn then return "q" end
	if moist > 0.60 then return "p" end
	return "|"
end, 0.74, "~")

-- POI placement helper with radial distance band & spacing
local placed_pois = {}
local function too_close(x, y, min_dist)
	local m2 = min_dist * min_dist
	for _, p in ipairs(placed_pois) do
		local dx = x - p.x
		local dy = y - p.y
		if dx * dx + dy * dy < m2 then return true end
	end
	return false
end

local function clear_apron(x, y, in_comp, floor_tile)
	floor_tile = floor_tile or "."
	for dy = -1, 1 do
		for dx = -1, 1 do
			local nx, ny = x + dx, y + dy
			if nx >= 2 and nx <= W - 1 and ny >= 2 and ny <= H - 1 then
				if BLOCKED[grid[ny][nx]] and grid[ny][nx] ~= "~" then
					grid[ny][nx] = floor_tile
					if in_comp then in_comp[ny * 256 + nx] = true end
				end
			end
		end
	end
end

local function pick_in_band(comp, dist_map, max_d, lo, hi, min_spacing, allow_tile)
	local cands = {}
	for _, p in ipairs(comp) do
		local d = dist_map[p[2] * 256 + p[1]]
		if d then
			local nd = d / max_d
			if nd >= lo and nd <= hi then
				if (not allow_tile or allow_tile(p[1], p[2])) and not too_close(p[1], p[2], min_spacing) then
					cands[#cands + 1] = p
				end
			end
		end
	end
	if #cands == 0 then
		-- Relax spacing first
		for _, p in ipairs(comp) do
			local d = dist_map[p[2] * 256 + p[1]]
			if d then
				local nd = d / max_d
				if nd >= math.max(0.02, lo - 0.12) and nd <= math.min(1.0, hi + 0.12) and not too_close(p[1], p[2], math.max(2, min_spacing - 2)) then
					cands[#cands + 1] = p
				end
			end
		end
	end
	if #cands == 0 then
		-- Final fallback: closest available tile in component
		for _, p in ipairs(comp) do
			if not too_close(p[1], p[2], 1.5) then
				cands[#cands + 1] = p
			end
		end
	end
	if #cands == 0 then return comp[1] end
	local idx = (rng and rng.range) and rng.range(1, #cands) or math.random(1, #cands)
	return cands[idx]
end

local function place_poi(tile_id, pos, in_comp, record_min)
	local x, y = pos[1], pos[2]
	if tile_id then
		grid[y][x] = tile_id
	end
	clear_apron(x, y, in_comp, ".")
	if record_min ~= false then
		placed_pois[#placed_pois + 1] = {x = x, y = y, id = tile_id or "spot"}
	end
	return {x, y}
end

-- Find a good central interior hub on Maj'Eyal for Derth
local maj_sumx, maj_sumy = 0, 0
for _, p in ipairs(maj_comp) do maj_sumx = maj_sumx + p[1]; maj_sumy = maj_sumy + p[2] end
local maj_cx = maj_sumx / math.max(1, #maj_comp)
local maj_cy = maj_sumy / math.max(1, #maj_comp)
-- Offset hub slightly randomly per run so the continent layout feels genuinely different
local hub_target_x = maj_cx + (hash2(7, 9, 401) - 0.5) * 16
local hub_target_y = maj_cy + (hash2(11, 13, 401) - 0.5) * 10
local derth_pos = maj_comp[1]
local best_hd = 1e9
for _, p in ipairs(maj_comp) do
	local d = (p[1] - hub_target_x)^2 + (p[2] - hub_target_y)^2
	if d < best_hd then best_hd = d; derth_pos = p end
end

local maj_dist, maj_maxd = compute_bfs_distances(derth_pos[1], derth_pos[2], maj_set)

-- Place Derth (Hub)
derth_pos = place_poi("derth", derth_pos, maj_set)
addSpot({derth_pos[1] - 1, derth_pos[2] - 1}, "zone-pop", "derth")

-- RING 1: Starter Towns & Tier 1 Dungeons (0.06 .. 0.34)
local trollmire_pos = place_poi("trollmire", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.08, 0.24, 5), maj_set)
local korpul_pos    = place_poi("kor-pul", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.08, 0.26, 5), maj_set)
local norgos_pos    = place_poi("norgos-lair", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.12, 0.30, 5), maj_set)
local scint_pos     = place_poi("scintillating-caves", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.14, 0.32, 5), maj_set)
local gloom_pos     = place_poi("heart-gloom", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.14, 0.32, 5), maj_set)
local rhaloren_pos  = place_poi("rhaloren-camp", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.16, 0.34, 5), maj_set)
local shatur_pos    = place_poi("shatur", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.16, 0.34, 6), maj_set)
local elvala_pos    = place_poi("elvala", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.18, 0.36, 6), maj_set)

-- Player start pops (0-indexed for T-Engine addSpot)
local function s(p) return {p[1] - 1, p[2] - 1} end
addSpot(s(derth_pos), "playerpop", "allied")
addSpot(s(shatur_pos), "playerpop", "thaloren")
addSpot(s(elvala_pos), "playerpop", "shaloren")
local low_undead_pos = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.20, 0.42, 4)
addSpot(s(low_undead_pos), "playerpop", "low-undead")

-- RING 2: Mid-Game Towns & Tier 2 Dungeons (0.30 .. 0.64)
local lasthope_pos  = place_poi("last-hope", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.28, 0.50, 6), maj_set)
local oldforest_pos = place_poi("old-forest", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.32, 0.56, 5), maj_set)
local maze_pos      = place_poi("maze", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.32, 0.56, 5), maj_set)
local sandworm_pos  = place_poi("sandworm", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.34, 0.60, 5), maj_set)
local daikara_pos   = place_poi("daikara", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.36, 0.62, 5), maj_set)
local halfling_pos  = place_poi("halfling-ruins", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.30, 0.54, 5), maj_set)
local zigur_pos     = place_poi("zigur", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.32, 0.58, 6), maj_set)
local iron_pos      = place_poi("iron-council", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.38, 0.66, 6), maj_set)
local ang_port_pos  = place_poi("angolwen-teleport", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.28, 0.55, 6), maj_set)
local ang_pos       = { math.max(3, ang_port_pos[1] - 2), ang_port_pos[2] }
grid[ang_pos[2]][ang_pos[1]] = "angolwen"

addSpot(s(lasthope_pos), "farportal-end", "last-hope")
addSpot(s(halfling_pos), "zone-pop", "halfling-ruins")
addSpot(s(zigur_pos), "zone-pop", "zigur")
addSpot(s(ang_pos), "zone-pop", "angolwen")
addSpot(s(ang_port_pos), "zone-pop", "angolwen-portal")
addSpot(s(iron_pos), "playerpop", "dwarf")
addSpot(s(iron_pos), "zone-pop", "reknor")
addSpot(s(iron_pos), "farportal-end", "iron-throne")

local lh_grave_pos   = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.30, 0.54, 4)
local lumber_pos     = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.32, 0.56, 4)
local antimagic_pos  = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.34, 0.58, 4)
local tempest_pos    = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.42, 0.68, 4)
local shertul_pos    = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.36, 0.60, 5)
addSpot(s(lh_grave_pos), "zone-pop", "last-hope-graveyard")
addSpot(s(lumber_pos), "zone-pop", "lumberjack-town")
addSpot(s(antimagic_pos), "zone-pop", "antimagic")
addSpot(s(tempest_pos), "zone-pop", "tempest-peak")
addSpot(s(shertul_pos), "zone-pop", "shertul-fortress")

-- RING 3: Late Maj'Eyal / Tier 3 (0.60 .. 0.96)
local dreadfell_pos  = place_poi("dreadfell", pick_in_band(maj_comp, maj_dist, maj_maxd, 0.62, 0.92, 6), maj_set)
local telmur_pos     = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.56, 0.88, 5)
local demon_pos      = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.58, 0.90, 4)
local caldera_pos    = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.52, 0.84, 4)
local sludge_pos     = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.60, 0.92, 4)
local conclave_pos   = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.54, 0.86, 4)
addSpot(s(telmur_pos), "zone-pop", "telmur")
addSpot(s(demon_pos), "farportal-end", "demon-plane-arrival")
addSpot(s(caldera_pos), "world-encounter", "noxious-caldera")
addSpot(s(sludge_pos), "world-encounter", "sludgenest")
addSpot(s(conclave_pos), "world-encounter", "conclave-vault")
addSpot(s(ang_port_pos), "world-encounter", "angolwen-quest")

-- Patrols, hostiles, and world-encounters across Maj'Eyal
for i = 1, 6 do
	local p = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.15, 0.65, 2)
	addSpot(s(p), "patrol", "allied-kingdoms")
end
for i = 1, 8 do
	local p = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.25, 0.90, 2)
	addSpot(s(p), "hostile", "maj-eyal")
end
for i = 1, 5 do
	local p = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.12, 0.70, 2)
	addSpot(s(p), "world-encounter", "brotherhood-alchemist")
end
for i = 1, 14 do
	local p = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.15, 0.85, 1)
	addSpot(s(p), "world-encounter", "maj-eyal")
end
for i = 1, 8 do
	local p = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.20, 0.60, 1)
	addSpot(s(p), "world-encounter", "lost-merchant")
end
for i = 1, 8 do
	local p = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.25, 0.65, 1)
	addSpot(s(p), "world-encounter", "angolwen")
end
for i = 1, 10 do
	local p = pick_in_band(maj_comp, maj_dist, maj_maxd, 0.55, 0.92, 1)
	addSpot(s(p), "world-encounter", "mark-spellblaze")
end

-- Island of Rel (Yeek start)
local irkkk_pos = place_poi("irkkk", rel_comp[math.max(1, math.floor(#rel_comp * 0.5))], rel_set)
local rel_dist, rel_maxd = compute_bfs_distances(irkkk_pos[1], irkkk_pos[2], rel_set)
local ritch_pos  = place_poi("ritch-tunnels", pick_in_band(rel_comp, rel_dist, rel_maxd, 0.15, 0.65, 3), rel_set)
local murgol_pos = place_poi("murgol-lair", pick_in_band(rel_comp, rel_dist, rel_maxd, 0.25, 0.80, 3), rel_set)
local reltun_pos = place_poi("rel-tunnel", pick_in_band(rel_comp, rel_dist, rel_maxd, 0.40, 0.95, 3), rel_set)
addSpot(s(irkkk_pos), "playerpop", "yeek")
addSpot(s(reltun_pos), "zone-pop", "rel-tunnel")

-- Charred Scar
local scar_mid = scar_comp[math.max(1, math.floor(#scar_comp * 0.5))]
place_poi("charred-scar", scar_mid, scar_set)

-- Far East: pick western-most coastal hub for Gates of Morning
local gom_pos = fe_comp[1]
for _, p in ipairs(fe_comp) do
	if p[1] < gom_pos[1] + 4 and math.abs(p[2] - 32) < math.abs(gom_pos[2] - 32) then
		gom_pos = p
	end
end
gom_pos = place_poi("gates-of-morning", gom_pos, fe_set)
local fe_dist, fe_maxd = compute_bfs_distances(gom_pos[1], gom_pos[2], fe_set)

local unrem_pos = place_poi("unremarkable-cave", pick_in_band(fe_comp, fe_dist, fe_maxd, 0.08, 0.26, 4), fe_set)
addSpot(s(unrem_pos), "farportal-end", "fareast")
addSpot(s(gom_pos), "farportal-end", "gates-of-morning")

-- Far East Near (0.12 .. 0.42)
local ardhungol_pos = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.14, 0.40, 5)
local eruan_pos     = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.16, 0.44, 5)
local vmoon_pos     = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.18, 0.46, 5)
local ruined_gom    = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.10, 0.30, 4)
addSpot(s(ardhungol_pos), "zone-pop", "ardhungol")
addSpot(s(eruan_pos), "zone-pop", "eruan")
addSpot(s(vmoon_pos), "zone-pop", "valley-moon-caverns")
addSpot(s(ruined_gom), "zone-pop", "ruined-gates-of-morning")

-- Far East Mid: 4 Orc Prides + Briagh (0.38 .. 0.74)
local gorbat_pos   = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.38, 0.68, 6)
local rakshor_pos  = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.40, 0.70, 6)
local vor_pos      = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.42, 0.72, 6)
local grushnak_pos = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.46, 0.76, 6)
local briagh_pos   = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.44, 0.76, 5)
local pits_pos     = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.42, 0.78, 5)
addSpot(s(gorbat_pos), "zone-pop", "gorbat-pride")
addSpot(s(rakshor_pos), "zone-pop", "rak-shor-pride")
addSpot(s(vor_pos), "zone-pop", "vor-pride")
addSpot({math.max(112, vor_pos[1] - 2), vor_pos[2] - 1}, "zone-pop", "vor-armoury")
addSpot(s(grushnak_pos), "zone-pop", "grushnak-pride")
addSpot(s(briagh_pos), "zone-pop", "briagh")
addSpot(s(pits_pos), "world-encounter", "orc-breeding-pits-spawn")

-- Far East Final: High Peak (0.74 .. 0.98)
local highpeak_pos = place_poi("high-peak", pick_in_band(fe_comp, fe_dist, fe_maxd, 0.74, 0.98, 6), fe_set)
addSpot(s(highpeak_pos), "zone-pop", "high-peak")

-- Far East patrols & encounters
for i = 1, 4 do
	local p = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.08, 0.38, 2)
	addSpot(s(p), "patrol", "sunwall")
end
for i = 1, 7 do
	local p = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.35, 0.85, 2)
	addSpot(s(p), "patrol", "orc-pride")
end
for i = 1, 20 do
	local p = pick_in_band(fe_comp, fe_dist, fe_maxd, 0.12, 0.90, 1)
	addSpot(s(p), "world-encounter", "fareast")
end

-- Named Regions & World Encounter Zones (0-indexed rects)
addZone({1, 1, 84, 55}, "zonename", _t"Maj'Eyal")
addZone({15, 57, 40, 71}, "zonename", _t"Island of Rel")
addZone({47, 58, 66, 72}, "zonename", _t"Charred Scar")
addZone({110, 2, 169, 65}, "zonename", _t"Far East")
addZone({8, 74, 76, 96}, "zonename", _t"Tar'Eyal")
addZone({math.max(1, lumber_pos[1] - 6), math.max(1, lumber_pos[2] - 6), math.min(82, lumber_pos[1] + 6), math.min(54, lumber_pos[2] + 6)}, "world-encounter", "lumberjack-cursed")
addZone({10, 10, 75, 45}, "world-encounter", "merchant-quest")
addZone({115, 10, 165, 62}, "world-encounter", "orc-breeding-pits")

return grid
