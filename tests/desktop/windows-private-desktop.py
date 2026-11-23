"""Run a test executable on an unshown Win32 desktop until the parent closes stdin."""
import ctypes as c
from ctypes import wintypes as w
import os
import subprocess
import sys
import threading
import uuid

user = c.WinDLL("user32", use_last_error=True)
kernel = c.WinDLL("kernel32", use_last_error=True)


class Startup(c.Structure):
    _fields_ = [("cb", w.DWORD), ("reserved", w.LPWSTR), ("desktop", w.LPWSTR),
                ("title", w.LPWSTR), ("settings", w.DWORD * 8),
                ("show", w.WORD), ("reserved_count", w.WORD),
                ("reserved_ptr", w.LPVOID), ("stdin", w.HANDLE),
                ("stdout", w.HANDLE), ("stderr", w.HANDLE)]


class Process(c.Structure):
    _fields_ = [("process", w.HANDLE), ("thread", w.HANDLE),
                ("pid", w.DWORD), ("tid", w.DWORD)]


user.CreateDesktopW.restype = w.HANDLE
user.CreateDesktopW.argtypes = [w.LPCWSTR, w.LPCWSTR, w.LPVOID, w.DWORD, w.DWORD, w.LPVOID]
user.CloseDesktop.argtypes = [w.HANDLE]
kernel.CreateProcessW.argtypes = [w.LPCWSTR, w.LPWSTR, w.LPVOID, w.LPVOID, w.BOOL,
                                  w.DWORD, w.LPVOID, w.LPCWSTR, c.POINTER(Startup), c.POINTER(Process)]
kernel.WaitForSingleObject.argtypes = [w.HANDLE, w.DWORD]
kernel.TerminateProcess.argtypes = [w.HANDLE, w.UINT]
kernel.GetExitCodeProcess.argtypes = [w.HANDLE, c.POINTER(w.DWORD)]
kernel.CloseHandle.argtypes = [w.HANDLE]


def main():
    name = "KK-Design-test-" + uuid.uuid4().hex
    desktop = user.CreateDesktopW(name, None, None, 0, 0x01FF, None)
    if not desktop:
        raise c.WinError(c.get_last_error())
    info, process = Startup(), Process()
    info.cb, info.desktop = c.sizeof(info), "WinSta0\\" + name
    command = c.create_unicode_buffer(subprocess.list2cmdline(sys.argv[1:]))
    try:
        if not kernel.CreateProcessW(sys.argv[1], command, None, None, False, 0x08000000,
                                     None, None, c.byref(info), c.byref(process)):
            raise c.WinError(c.get_last_error())
        kernel.CloseHandle(process.thread)
        done = threading.Event()
        def wait_parent():
            os.read(sys.stdin.fileno(), 1)
            done.set()
        threading.Thread(target=wait_parent, daemon=True).start()
        while kernel.WaitForSingleObject(process.process, 200) == 258:
            if done.is_set():
                kernel.TerminateProcess(process.process, 0)
                kernel.WaitForSingleObject(process.process, 5000)
                break
        code = w.DWORD()
        if not kernel.GetExitCodeProcess(process.process, c.byref(code)):
            raise c.WinError(c.get_last_error())
        return code.value
    finally:
        if process.process:
            kernel.CloseHandle(process.process)
        user.CloseDesktop(desktop)


if __name__ == "__main__":
    sys.exit(main())
