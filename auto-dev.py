"""
AI漫剧生成器 - 自动化开发脚本
用法: python auto-dev.py 5
"""
import subprocess
import json
import sys
import os
import time
from datetime import datetime

PROJECT_DIR = os.path.dirname(os.path.abspath(__file__))
LOG_DIR = os.path.join(PROJECT_DIR, "auto-dev-logs")
PROMPT = "请按 CLAUDE.md 中的工作流程继续开发"
RUNNER_SCRIPT = os.path.join(LOG_DIR, "_runner.py")


def log(msg, level="INFO"):
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    colors = {"INFO": "\033[97m", "SUCCESS": "\033[92m", "WARN": "\033[93m", "ERROR": "\033[91m", "CYAN": "\033[96m"}
    reset = "\033[0m"
    color = colors.get(level, colors["INFO"])
    line = f"[{ts}] [{level}] {msg}"
    print(f"{color}{line}{reset}", flush=True)
    return line


def get_progress():
    path = os.path.join(PROJECT_DIR, "feature_list.json")
    with open(path, encoding="utf-8") as f:
        features = json.load(f)
    total = len(features)
    done = sum(1 for f in features if f.get("passes"))
    remaining = total - done
    next_feat = next((f for f in features if not f.get("passes")), None)
    return {
        "total": total,
        "done": done,
        "remaining": remaining,
        "next_desc": next_feat["description"] if next_feat else "",
        "next_cat": next_feat["category"] if next_feat else "",
    }


def write_runner():
    """生成在独立窗口中运行的脚本"""
    code = r'''
import subprocess, json, sys, os, time

os.chdir(r"%s")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

prompt = r"""%s"""
log_file = r"%s"

cmd = [
    "claude", "-p", prompt,
    "--output-format", "stream-json",
    "--include-partial-messages",
    "--dangerously-skip-permissions",
    "--verbose",
]

log_f = open(log_file, "w", encoding="utf-8")
start = time.time()

try:
    proc = subprocess.Popen(
        cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, bufsize=1, encoding="utf-8", errors="replace",
        cwd=r"%s",
    )
    for line in proc.stdout:
        line = line.rstrip("\n")
        if not line:
            continue
        log_f.write(line + "\n")
        log_f.flush()
        try:
            data = json.loads(line)
        except json.JSONDecodeError:
            print(line, flush=True)
            continue
        kind = data.get("type", "")
        if kind == "content_block_delta":
            delta = data.get("delta", {})
            if delta.get("type") == "text_delta":
                print(delta.get("text", ""), end="", flush=True)
        elif kind == "content_block_start":
            block = data.get("content_block", {})
            if block.get("type") == "tool_use":
                print(f"\n  [工具] {block.get('name', '?')}", flush=True)
        elif kind == "message_delta":
            stop = data.get("delta", {}).get("stop_reason")
            if stop:
                print(f"\n  [完成] {stop}", flush=True)
        elif kind == "result":
            print("\n", flush=True)
    proc.wait()
    elapsed = time.strftime("%%H:%%M:%%S", time.gmtime(time.time() - start))
    print(f"\n{'='*50}", flush=True)
    print(f"  Claude Code 执行完毕 (耗时: {elapsed})", flush=True)
    print(f"{'='*50}", flush=True)
    log_f.close()
except Exception as e:
    print(f"\n异常: {e}", flush=True)
    log_f.close()
'''
    with open(RUNNER_SCRIPT, "w", encoding="utf-8") as f:
        f.write(code)


def main():
    if len(sys.argv) < 2:
        print("用法: python auto-dev.py <迭代次数>")
        print("示例: python auto-dev.py 5")
        sys.exit(1)

    iterations = int(sys.argv[1])

    os.makedirs(LOG_DIR, exist_ok=True)
    os.chdir(PROJECT_DIR)

    session_ts = datetime.now().strftime("%Y%m%d-%H%M%S")

    log("=============================================")
    log("   AI漫剧生成器 - 自动化开发流程启动")
    log("=============================================")
    log(f"计划迭代: {iterations} 次")
    log(f"日志目录: {LOG_DIR}")

    prog = get_progress()
    log(f"初始进度: {prog['done']}/{prog['total']} 完成, 剩余 {prog['remaining']} 个功能")

    if prog["remaining"] == 0:
        log("所有功能已全部完成, 无需执行!", "SUCCESS")
        return

    for i in range(1, iterations + 1):
        log("")
        log("=============================================")
        log(f"  迭代 {i} / {iterations}")
        log("=============================================")

        prog = get_progress()
        log(f"当前进度: {prog['done']}/{prog['total']} (剩余 {prog['remaining']})")

        if prog["remaining"] == 0:
            log("所有功能已全部完成!", "SUCCESS")
            break

        log(f"下一个功能 [{prog['next_cat']}]: {prog['next_desc']}", "CYAN")

        iter_log = os.path.join(LOG_DIR, f"iter-{i:03d}-{session_ts}.log")
        start = time.time()

        # 写入 runner 脚本（嵌入当前参数）
        code = f'''
import subprocess, json, sys, os, time

os.chdir(r"{PROJECT_DIR}")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

prompt = """请按 CLAUDE.md 中的工作流程继续开发"""
log_file = r"{iter_log}"
iteration = {i}
total_iter = {iterations}

cmd = [
    "claude", "-p", prompt,
    "--output-format", "stream-json",
    "--include-partial-messages",
    "--dangerously-skip-permissions",
    "--verbose",
]

log_f = open(log_file, "w", encoding="utf-8")
start = time.time()

print("=" * 50, flush=True)
print(f"  迭代 {{iteration}} / {{total_iter}}", flush=True)
print("=" * 50, flush=True)
print("", flush=True)
print(">>> Claude Code 开始执行...", flush=True)
print("", flush=True)

try:
    proc = subprocess.Popen(
        cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, bufsize=1, encoding="utf-8", errors="replace",
        cwd=r"{PROJECT_DIR}",
    )
    for line in proc.stdout:
        line = line.rstrip("\\n")
        if not line:
            continue
        log_f.write(line + "\\n")
        log_f.flush()

        # 1) 非 JSON 行直接显示
        try:
            data = json.loads(line)
        except json.JSONDecodeError:
            print(line, flush=True)
            continue

        outer = data.get("type", "")

        # 2) stream_event: 所有流式输出都在这层, 只提取有显示价值的字段
        if outer == "stream_event":
            evt = data.get("event", {{}})
            et = evt.get("type", "")
            # content_block_delta: 文本/思考/工具参数的增量
            if et == "content_block_delta":
                delta = evt.get("delta", {{}})
                dt = delta.get("type", "")
                if dt == "text_delta":
                    print(delta.get("text", ""), end="", flush=True)
                elif dt == "thinking_delta":
                    pass  # 跳过内部思考, 不显示
                elif dt == "input_json_delta":
                    pass  # 工具参数 JSON 片段, 不显示
                # 未知 delta 类型静默跳过

            # content_block_start: 文本块/工具调用开始
            elif et == "content_block_start":
                block = evt.get("content_block", {{}})
                bt = block.get("type", "")
                if bt == "tool_use":
                    print(f"\\n  [工具] {{block.get('name', '?')}}", flush=True)
                # text / thinking 等类型不需要打印

            # content_block_stop: 块结束, 不需要处理
            # message_start: 不需要处理
            # message_delta: 可能有 stop_reason
            elif et == "message_delta":
                stop = evt.get("delta", {{}}).get("stop_reason")
                if stop:
                    print(f"\\n", flush=True)
            # 其他 event_type 静默跳过

        # 3) assistant: 中间消息快照, 不需要额外处理
        elif outer == "assistant":
            pass

        # 4) result: 最终结果
        elif outer == "result":
            result_text = data.get("result", "")
            if result_text:
                print(f"\\n{{result_text}}", flush=True)

        # 5) system / 其他未知类型: 静默跳过
    proc.wait()
    elapsed = time.strftime("%H:%M:%S", time.gmtime(time.time() - start))
    print("", flush=True)
    print("=" * 50, flush=True)
    print(f"  Claude Code 执行完毕 (耗时: {{elapsed}})", flush=True)
    print("=" * 50, flush=True)
    print("  5 秒后自动关闭窗口...", flush=True)
    log_f.close()
    time.sleep(5)
except Exception as e:
    print(f"\\n异常: {{e}}", flush=True)
    log_f.close()
'''
        runner_path = os.path.join(LOG_DIR, f"_runner-{i}.py")
        with open(runner_path, "w", encoding="utf-8") as f:
            f.write(code)

        log(">>> 已打开新窗口运行 Claude Code, 等待完成...", "CYAN")

        proc = subprocess.Popen(
            [sys.executable, runner_path],
            creationflags=subprocess.CREATE_NEW_CONSOLE,
        )
        proc.wait()

        elapsed = time.time() - start
        elapsed_str = time.strftime("%H:%M:%S", time.gmtime(elapsed))

        if proc.returncode == 0:
            log(f"<<< 新窗口已关闭 (耗时: {elapsed_str})", "SUCCESS")
        else:
            log(f"<<< 新窗口异常退出, 退出码: {proc.returncode} (耗时: {elapsed_str})", "WARN")

        # 清理临时脚本
        try:
            os.remove(runner_path)
        except OSError:
            pass

        after_prog = get_progress()
        delta = after_prog["done"] - prog["done"]
        if delta > 0:
            log(f"本轮完成 {delta} 个功能", "SUCCESS")
        else:
            log("本轮未完成新功能 (可能遇到阻塞)", "WARN")
        log(f"更新进度: {after_prog['done']}/{after_prog['total']}")

        if i < iterations and after_prog["remaining"] > 0:
            log("等待 5 秒后继续...")
            time.sleep(5)

    log("")
    log("=============================================")
    log("   自动化开发流程结束")
    log("=============================================")

    final = get_progress()
    log(f"最终进度: {final['done']}/{final['total']} 完成")

    if final["remaining"] == 0:
        log("所有功能已全部完成!", "SUCCESS")
    else:
        log(f"剩余 {final['remaining']} 个功能待实现", "WARN")
        log(f"可再次运行: python auto-dev.py {final['remaining']}")

    log(f"日志目录: {LOG_DIR}")


if __name__ == "__main__":
    main()
