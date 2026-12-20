# HSQLDB 安装与切换

HyperSQL 的 Java 发行包包含数据库引擎、JDBC 驱动和工具。这里以 2.7.4 为例，演示如何在已有 Java 环境中核对文件和库的生命周期。依据 [官方运行指南](https://hsqldb.org/doc/2.0/guide/running-chapt.html) 整理。[手册实测](/products/hsqldb/#capture)使用 2.7.0 镜像。

## 选择 JAR 和目录

官方发行包提供面向 Java 11 的模块化 JAR 和面向 Java 8 的构建。下文采用 JDK 17，从发行包根目录执行命令。只将一套匹配的 JAR 加入应用路径，先核对同名文件是否来自不同发行版。

| 组件 | 作用 | 常见误判 |
| --- | --- | --- |
| `lib/hsqldb.jar` | 引擎和 JDBC 驱动 | 仅引入驱动不会自动打开某个文件库 |
| `lib/sqltool.jar` | 命令行 SQL 客户端 | 工具与驱动分开分发，保留相邻路径 |
| `sqltool.rc` | 用户自己的连接配置 | 文件名不是数据库的名称 |

只在应用内通过 JDBC 调用时，可以使用 Maven 坐标 `org.hsqldb:hsqldb:2.7.4`。若还需操作 SqlTool，按 [官方工具说明](https://hsqldb.org/doc/2.0/util-guide/sqltool-chapt.html) 核对它与引擎 JAR 的放置关系。

## 安装验证

```bash
java -version
java -jar lib/sqltool.jar --help
```

帮助正常仅代表工具可以启动。再在当前目录创建只用于此演示的 `demo.rc`，内容按行书写，最后一行保留 `password` 关键字，表示新建内存目录的空口令。

```text
urlid dispatch
url jdbc:hsqldb:mem:dispatch
username SA
password
```

```bash
java -jar lib/sqltool.jar --rcFile=demo.rc --sql="CALL DATABASE_VERSION();" dispatch
```

引擎应报告 2.7.4。若只出现找不到配置项，检查参数末尾的 `dispatch` 是否与 `urlid` 一致。若提示驱动缺失，检查 `hsqldb.jar` 是否仍在工具 JAR 旁边。真实账户凭据不要写进版本库。

## Docker

练习使用 JVM 内存目录，不需要服务器网络。若应用在容器内以 `file:` 运行，必须规划持久目录，保存同一数据库前缀下的相关文件。把内存表改成 CACHED 表并不能让 `mem:` 数据库跨进程保存。容器内的练习库随 SqlTool 进程结束而释放。

## 版本切换

先记录 `DATABASE_VERSION()`、目录类型和 JVM 版本。内存案例可用新 JAR 重放整段脚本。已有文件库应先验证备份可恢复，并在独立副本上完成升级，保留旧引擎与原文件作为回退基线。常规维护前由管理员协调连接，正常关闭专属库后再处理目录。不要让两套嵌入式 JVM 同时打开同一组文件。

参阅 [系统管理](https://hsqldb.org/doc/2.0/guide/management-chapt.html) 和 [2.7.4 版本专题](./version/hsqldb-2.7.4)。

资料核对日期：2026-12-19。
