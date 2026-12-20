# H2 安装与切换

目标是在一个 JVM 中打开临时库，确认应用实际加载的 H2 版本。下面选用 2.3.232 作为复现基线。命令根据 [H2 官方快速入门](https://www.h2database.com/html/quickstart.html) 与 [运行模式](https://www.h2database.com/html/features.html) 整理。[手册实测](/products/h2/#capture)在容器内运行 H2 2.3.232。

## 为测试准备驱动

已有 Maven 工程可以在测试依赖中声明坐标 `com.h2database:h2:2.3.232`，作用域选择 `test`。如果项目使用 Spring Boot 的依赖管理，先核对实际解析的 H2 版本，避免应用打包后同时包含两个驱动。也可以直接使用本地已有的发行 JAR。下文约定当前目录包含 `h2-2.3.232.jar`，用 JDK 17 演示。

```bash
java -version
java -cp h2-2.3.232.jar org.h2.tools.Shell -help
```

若 Shell 的帮助页无法打开，先查 JAR 文件名、所在目录、Java 可执行文件路径与类路径。此时尚未连接数据库，修改数据库用户名或端口不会解决问题。

## 选择存储方式

| 场景 | 地址 | 验证重点 |
| --- | --- | --- |
| 单连接短测试 | `jdbc:h2:mem:` | 每条连接使用自己的库 |
| 同一测试内共享 | `jdbc:h2:mem:orders` | 同 JVM 与类加载环境下共享名称 |
| 重启后保留 | `jdbc:h2:file:./data/orders` | 相对路径依赖进程工作目录 |

文件地址填写数据库前缀。H2 可在路径不存在时创建空库，因此连接已初始化的文件库时，建议加入 `;IFEXISTS=TRUE`。先核对文件位置与访问权限，再判断空表是否源于迁移遗漏。

## 安装验证

以下仅连接一次性内存库。空口令限这个新建的本地样例。独立服务与共享数据库应使用单独配置的账户。

```bash
java -cp h2-2.3.232.jar org.h2.tools.Shell -url jdbc:h2:mem:orders -user sa -password "" -sql "SELECT H2VERSION() AS engine_version, 6 * 7 AS answer;"
```

核对版本包含 `2.3.232`，计算列为 42。该命令退出后内存库就会随 JVM 消失。若要连续创建表和读写数据，按 [连接与执行](./cli) 保持同一交互会话。

## Docker

进程内运行只要求应用能加载 JAR。把 H2 放进另一个容器会引入独立 JVM、网络连接和单独的文件目录，无法用容器中的同名内存库检查宿主进程的测试数据。教学案例使用同一 JVM 内的嵌入式数据库。

## 版本切换

先记录当前驱动版本和 JDBC URL。纯内存测试可在新的 JVM 重新建表并回放数据。已有 1.4 系列文件迁到 2.x 时，用旧引擎的 `SCRIPT` 导出，保留原文件，在新建的目标库用 `RUNSCRIPT` 导入。检查标识列、数值精度和业务合计。详见 [官方迁移指南](https://www.h2database.com/html/migration-to-v2.html) 与 [2.3.232 版本专题](./version/h2-2.3.232)。

资料核对日期：2026-12-19。
