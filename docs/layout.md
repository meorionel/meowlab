可以按 **“视觉分层”和“碰撞逻辑分离”** 来设计，不要把所有东西都塞进一个二维数组里。

## 一、地图分层推荐

从下到上可以这样：

```txt
背景层 Background
↓
地形层 Terrain
↓
地面装饰层 Ground Deco
↓
物体底层 Object Base
↓
角色层 Character
↓
物体上层 Object Top
↓
特效 / UI 层 Effects / UI
```

具体例子：

```txt
Background：纯色背景、远景天空等
Terrain：水、沙滩、草地、石路、岛屿边缘
Ground Deco：小花、草丛、地面裂纹、落叶
Object Base：树干、桌子腿、椅子、围栏底部
Character：玩家、猫、NPC
Object Top：树冠、屋顶、桌面、桥的栏杆
Effects：点击特效、表情气泡、名字、交互提示
UI：右上角按钮、背包、设置
```

重点是：
**角色不一定永远在最上面。**
角色应该在“地面物体”和“遮挡物上层”之间。

---

## 二、二维数组不要只存一种信息

可以拆成多个 map：

```ts
terrainMap = [
  ["water", "water", "sand"],
  ["water", "grass", "grass"],
]

collisionMap = [
  [1, 1, 0],
  [1, 0, 0],
]

objectMap = [
  [null, null, null],
  [null, "tree", null],
]
```

其中：

```txt
terrainMap：负责显示地形
collisionMap：负责能不能走
objectMap：负责物体摆放
```

不要让 tileId 自己承担所有逻辑，否则后面会很乱。

---

## 三、角色在哪一层？

角色建议放在独立的 `characterLayer`：

```ts
const layers = {
  background,
  terrain,
  groundDeco,
  objectBase,
  character,
  objectTop,
  effects,
  ui,
}
```

角色精灵放这里：

```ts
characterLayer.addChild(playerSprite)
```

但是要注意：
**同一层里的对象还需要根据 y 坐标排序。**

例如：

```ts
characterLayer.sortableChildren = true

playerSprite.zIndex = playerSprite.y
treeBase.zIndex = treeBase.y
npcSprite.zIndex = npcSprite.y
```

这样可以实现：

```txt
角色在树前面时，挡住树干
角色走到树后面时，被树冠 / 树干挡住
```

更常见的做法是建一个 `sortLayer`：

```txt
terrainLayer
groundDecoLayer
sortLayer       ← 树干、角色、家具、NPC 都在这里，按 y 排序
topLayer        ← 树冠、屋顶等永远遮挡角色的部分
uiLayer
```

---

## 四、物体怎么处理上下层？

一个物体可以拆成两部分。

比如树：

```txt
treeBase：树干，参与 y 排序
treeTop：树冠，永远盖在角色上方
```

结构：

```ts
{
  id: "tree_01",
  x: 5,
  y: 8,
  baseSprite: "tree_trunk",
  topSprite: "tree_crown",
  collision: [
    [0, 1, 0],
    [0, 1, 0],
  ]
}
```

视觉上：

```txt
objectBase / sortLayer：树干
objectTop：树冠
collisionMap：树干位置不可走
```

这样角色可以：

```txt
走到树前面：角色挡住树干
走到树后面：树冠挡住角色
不能穿过树干：碰撞阻止移动
```

---

## 五、不同物体的处理方式

### 1. 水

```txt
显示层：terrainLayer
碰撞：不可走
交互：可钓鱼 / 可浇水 / 可坐船
```

```ts
{
  type: "water",
  walkable: false,
  interactable: true,
  action: "fish"
}
```

---

### 2. 草地 / 沙滩 / 地板

```txt
显示层：terrainLayer
碰撞：可走
交互：通常没有
```

```ts
{
  type: "grass",
  walkable: true
}
```

---

### 3. 小花 / 草丛

如果只是装饰：

```txt
显示层：groundDecoLayer
碰撞：可走
```

如果是大草丛：

```txt
显示层：sortLayer
碰撞：可走 / 慢速
遮挡：角色可从后面穿过
```

---

### 4. 树 / 石头 / 家具

```txt
显示层：sortLayer + topLayer
碰撞：不可走
交互：可点击 / 可移动 / 可收纳
```

---

### 5. 桥

桥比较特殊，可以这样：

```txt
bridgeBase：桥面，角色可以走
bridgeTop：栏杆，挡住角色
water：仍然在地形层
```

碰撞逻辑不是看水，而是看最上面的可走层：

```ts
if (bridgeMap[y][x]) {
  walkable = true
} else if (terrainMap[y][x] === "water") {
  walkable = false
}
```

---

## 六、角色移动判断流程

角色移动时不要直接改位置，先判断目标格子：

```ts
function canMoveTo(x, y) {
  if (x < 0 || y < 0) return false

  const terrain = terrainMap[y][x]
  const object = objectMap[y][x]

  if (terrain === "water") return false

  if (object?.collision === "block") return false

  return true
}
```

更完整一点：

```ts
function getTileRule(x, y) {
  const terrain = terrainMap[y][x]
  const object = objectMap[y][x]
  const bridge = bridgeMap[y][x]

  if (bridge) {
    return {
      walkable: true,
      speed: 1,
    }
  }

  if (object?.block) {
    return {
      walkable: false,
    }
  }

  if (terrain === "water") {
    return {
      walkable: false,
    }
  }

  return {
    walkable: true,
    speed: terrain === "mud" ? 0.5 : 1,
  }
}
```

---

## 七、推荐的数据结构

```ts
type TileType = "water" | "sand" | "grass" | "stone"

type TerrainTile = {
  id: string
  type: TileType
  walkable: boolean
}

type SceneObject = {
  id: string
  type: "tree" | "bench" | "flower" | "table"
  x: number
  y: number
  width: number
  height: number
  collision?: boolean
  interactable?: boolean
  renderMode: "ground" | "sort" | "top" | "split"
}
```

地图数据：

```ts
type MapData = {
  width: number
  height: number
  terrain: string[][]
  objects: SceneObject[]
}
```

---

## 八、最推荐的设计

你的游戏是像素风在线房间，我建议这样做：

```txt
1. terrainMap
负责水、草地、沙滩、岛屿边缘

2. groundDecoMap
负责小花、小草、石子，通常不影响移动

3. objectList
负责树、家具、长椅、围栏、猫窝等

4. collisionMap
由 terrainMap + objectList 动态计算出来

5. sortLayer
放角色、NPC、家具主体、树干

6. topLayer
放树冠、屋顶、前景遮挡物
```

核心原则：

```txt
地图显示是一套逻辑
角色碰撞是一套逻辑
上下遮挡是一套逻辑
交互行为是一套逻辑
```

不要混在一个二维数组里。
这样后面加家具移动、多人同步、猫咪跟随、装饰房间都会轻松很多。
