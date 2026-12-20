# Qdrant 安装与切换

资料核对日期：2026-12-19。

本章以 1.15.0 的 Query API 为阅读基线，讲解如何让一个本地服务接收向量和过滤条件。示例依据[官方安装指南](https://qdrant.tech/documentation/installation/)编写。[手册实测](/products/qdrant/#capture)使用单节点 Qdrant 1.15.0 容器。新部署应单独核对受支持的补丁版本。

## 先选择运行方式

分析三个二维向量只需要单机实例和 HTTP 客户端。若已有获准使用的服务器，先取得测试用集合的命名范围、访问地址和认证方式，无需再准备一个服务器。若此前已为目标平台准备好发行包，可解压到独立程序目录，在空的工作目录中启动二进制程序，并按[官方配置](https://qdrant.tech/documentation/ops-configuration/configuration/)设置数据路径和监听地址。启动前先核对版本。

```bash
./qdrant --version
```

程序目录、配置文件、数据目录和备份位置应分别记录。向量数据及索引会持久化，需要确保服务账号拥有指定目录的读写权限。开发机上先将服务绑定到回环地址。需要团队共享时先配置访问控制与加密连接，不能仅将本机示例改为通配地址。

## Docker

[官方本地入门](https://qdrant.tech/documentation/quickstart/) 约定 HTTP 使用 6333，gRPC 使用 6334。理解下面的映射有助于排查浏览器能访问控制台而 SDK 无法连接的情况。片段只说明已准备好的练习环境如何布置端口与持久卷。

```yaml
services:
  vectors:
    image: qdrant/qdrant:v1.15.0
    ports:
      - "127.0.0.1:6333:6333"
      - "127.0.0.1:6334:6334"
    volumes:
      - course_vectors:/qdrant/storage
volumes:
  course_vectors:
```

这个标签仅用于复现历史 API，正式部署前应固定经评估的版本与镜像摘要。不要让两个实例同时写同一个存储卷。Windows 环境还要核对挂载方式和底层文件系统是否符合引擎要求。

## 安装验证

在已启动的本地实例上，用只读请求分别查询版本与集合列表。

```bash
curl -fsS http://127.0.0.1:6333/
curl -fsS http://127.0.0.1:6333/collections
```

记录版本号和 HTTP 状态。新环境的集合列表可以为空。若这两步成功，按[检索样例](./syntax/#example)在单独集合中验证写入与过滤。服务重启后的点数、指定 ID 和类别也应与重启前一致。

## 版本切换

先按[官方升级顺序](https://qdrant.tech/documentation/upgrades/)逐个核对中间次版本及其补丁，准备快照和可恢复的旧部署配置。恢复测试应使用独立卷，比较点数、向量维度、距离指标与过滤结果。若升级过程改写了存储格式，回退要通过兼容备份恢复，不能仅把旧程序指向升级后的卷。
