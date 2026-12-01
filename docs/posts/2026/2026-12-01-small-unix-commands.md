---
title: 让 yes 说三声 no
date: 2026-12-01
tags:
  - Unix
  - Shell
description: 从让 yes 连说三声 no 开始，看看一行文字、一个退出状态和一个冒号怎样让 Unix 命令配合起来。
outline: deep
aside: true
---

# 让 yes 说三声 no

<!-- DESC SEP -->

从让 yes 连说三声 no 开始，看看一行文字、一个退出状态和一个冒号怎样让 Unix 命令配合起来。

<!-- DESC SEP -->

```console
$ yes no | head -n 3
no
no
no
```

谁数到了三？是右边的 `head`。左边的 `yes` 连数都没数，一直在写 `no`。中间那根竖线是一条管道，把前一个命令的输出接到后一个命令的输入。读够三行，`head` 就退出。管道的读端随之关闭，`yes` 再写时，通常就会收到让它终止的信号 `SIGPIPE`。屏幕上恰好留下三行。[Linux 管道手册](https://man7.org/linux/man-pages/man7/pipe.7.html)

单独敲 `yes`，它会一行接一行地写 `y`。这正好派得上用场。有些程序每做一步都要从标准输入读一行答复。把 `yes` 接过去，就相当于有人守在键盘前，一遍遍按下 y 和回车。程序问几遍都行，`yes` 甚至用不着看问题。给它一个参数，就连回答的内容也换得掉。[uutils 的 yes 手册](https://uutils.org/coreutils/docs/utils/yes.html)

这么小的命令也有版本号。在 uutils coreutils 0.10.0 上，`yes --version` 会报出 `yes (uutils coreutils) 0.10.0`。括号里是提供它的工具集，顺着这个名字找，会找到一份 Rust 源码。[uutils 的 yes.rs](https://github.com/uutils/coreutils/blob/0.10.0/src/uu/yes/src/yes.rs)

## 最早的循环只有两行

把时间拨回 1979 年。Unix 第七版里的 `yes`，干活的代码一眼就能读完。[Unix V7 的 yes.c](https://github.com/dspinellis/unix-history-repo/blob/Research-V7/usr/src/cmd/yes.c)

```c
for (;;)
    printf("%s\n", argc>1? argv[1]: "y");
```

`for (;;)` 没写停止条件，跑完一圈就再来一圈。每一圈，`printf` 把第一个参数印成一行。没给参数，就印一个 `y` 加换行。当年的 `yes no thanks` 会一直说 `no`，那个 `thanks` 从头到尾都轮不上。

到了 2015 年，GNU coreutils 给自己的 `yes` 加了一块缓冲区。替人按几下回车，快慢无所谓。要用它生成大批测试数据，速度就值得一量。开发者测了测，发现程序花了不少工夫反复量字符串长度、搬运相同的字节。既然每一行都一样，何必每次从头拼？把许多行预先排好，一遍遍送出同一块就行。[GNU 当年的优化提交](https://github.com/coreutils/coreutils/commit/35217221c211f3116f374f305654462195aa634a)

2021 年，Robert Henry 在这条提交下留了句话：「你逗我呢。我差不多是看着 Bill Joy 写出第一版 yes 的。三行，五分钟，问题解决。」[评论原文](https://github.com/coreutils/coreutils/commit/35217221c211f3116f374f305654462195aa634a#commitcomment-49276569)

再看提交里测速用的那条命令，`yes >/dev/null`。这下好了，连扔掉 `y` 都快多了。

今天翻开 GNU 的 `yes.c`，还能在按块写出的分支里看到这个主意。[GNU 的 yes.c](https://github.com/coreutils/coreutils/blob/ec239f7ff4ba5d118ff1f47b5a1dd414b8b68721/src/yes.c)

```c
if (bufused > copysize)
  repeat_pattern (buf, buf, copysize, bufused);
while (full_write (STDOUT_FILENO, buf, bufused) == bufused)
  continue;
```

`buf` 里起初有一行。空间宽裕，`repeat_pattern` 就把这一行复制成许多行。下面的 `while` 每成功写完一整块，就回到原处再写一遍。读到开头那三个 `no` 时，`head` 依旧数到三就走，哪管对面已经备好了多少行。

## 屏幕上写着 false

再请 Bash 做一道判断题。

```bash
if echo false; then
  echo '进来了'
fi
```

屏幕上先出现 `false`，接着就出现「进来了」。第一行明明写着假，门还是开了。

在 Bash 里，`if` 会执行跟在它后面的命令，然后查看命令的**退出状态**。零表示成功，进入 `then` 分支。刚才交给 `echo` 的差事，是把五个字母写到屏幕上。它办到了，返回零。至于那五个字母拼成什么，`if` 从头到尾都没看。[Bash 条件语句手册](https://www.gnu.org/software/bash/manual/html_node/Conditional-Constructs.html)

现在把 `echo` 擦掉，留下 `if false; then`。这回 Bash 真会执行一个叫 `false` 的命令。它什么也不印，交回来一个 `1`，门就关着。把它换成 `true`，同样安安静静，交回来的却是 `0`。于是 `while true` 也读得通了。每轮开始前，循环照例问一次；这个命令每次都说可以继续。

平常在 Bash 里敲这两个名字，执行的是内建命令。GNU coreutils 也提供两个可以独立运行的程序。翻开各自的源文件，除去引入头文件的一行，每个文件都只剩一句。[true-true.c](https://github.com/coreutils/coreutils/blob/ec239f7ff4ba5d118ff1f47b5a1dd414b8b68721/src/true-true.c) · [true-false.c](https://github.com/coreutils/coreutils/blob/ec239f7ff4ba5d118ff1f47b5a1dd414b8b68721/src/true-false.c)

```c
/* true-true.c */
enum true_modes true_mode = TRUE_TRUE;

/* true-false.c */
enum true_modes true_mode = TRUE_FALSE;
```

两者共用的 `true.c` 到了末尾都是一句 `return EXIT_STATUS;`。这个退出状态怎么算？往文件开头翻，有这么一行。[GNU 的 true.c](https://github.com/coreutils/coreutils/blob/ec239f7ff4ba5d118ff1f47b5a1dd414b8b68721/src/true.c)

```c
#define EXIT_STATUS (true_mode != TRUE_TRUE)
```

`!=` 读作「不等于」。代入 `true` 的模式，两边相等，「不等于」这句话就为假，C 算出 `0`，正好是 shell 里的成功。轮到 `false`，两边确实不等，C 算出 `1`。同一道判断题，两份程序各自领走了自己的答案。

## 一个冒号也算命令

翻开 Bash 的 `colon.def`，会发现 `true` 还有个同事，名字只有一个标点。`true` 和 `:` 都指向下面这个函数。传进来的参数也有个贴切的名字，叫 `ignore`。[Bash 的 colon.def](https://sources.debian.org/src/bash/5.1-2%2Bdeb11u1/builtins/colon.def)

```c
int
colon_builtin (ignore)
     WORD_LIST *ignore;
{
  return (0);
}
```

一条什么都不做的命令，放在这里倒很合适。假设脚本还没设过端口号，在 Bash 里敲两行。

```console
$ : "${port:=8080}"
$ echo "$port"
8080
```

第一行看起来空手而归，第二行却摸出了一个端口号。事情发生在冒号上场以前。Bash 得先算出要递给命令的参数，`${port:=8080}` 的意思是，若 `port` 未设置或值为空，就给它赋值 `8080`，再取出变量的值。等冒号接过 `8080`，赋值早已完成，它尽可以什么都不做。[Bash 参数展开手册](https://www.gnu.org/software/bash/manual/html_node/Shell-Parameter-Expansion.html)

把行首那个冒号擦掉呢？Bash 依旧会把 `"${port:=8080}"` 展开成 `8080`。只是这一次，那个数字站到了命令的位置上。于是 Bash 动身去找一条名叫 `8080` 的命令。
