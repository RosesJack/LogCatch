// 原生 Shell 跨进程测试使用的 COM 接口声明，GUID 与 Windows SDK 保持一致。
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

[ComVisible(true), Guid("7F9185B0-CB92-43C5-80A9-92277A4F7B54"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IExecuteCommand {
    void SetKeyState(uint state);
    void SetParameters([MarshalAs(UnmanagedType.LPWStr)] string value);
    void SetPosition(Point point);
    void SetShowWindow(int show);
    void SetNoShowUI([MarshalAs(UnmanagedType.Bool)] bool noUI);
    void SetDirectory([MarshalAs(UnmanagedType.LPWStr)] string value);
    void Execute();
}
[StructLayout(LayoutKind.Sequential)] public struct Point { public int X, Y; }
[ComVisible(true), Guid("1C9CD5BB-98E9-4491-A60F-31AACC72B83C"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IObjectWithSelection {
    void SetSelection(IShellItemArray items);
    void GetSelection(ref Guid iid, out IntPtr items);
}
[ComImport, Guid("B63EA76D-1F85-456F-A19C-48159EFA858B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItemArray {
    void BindToHandler(IntPtr context, ref Guid handler, ref Guid iid, out IntPtr value);
    void GetPropertyStore(int flags, ref Guid iid, out IntPtr value);
    void GetPropertyDescriptionList(IntPtr key, ref Guid iid, out IntPtr value);
    void GetAttributes(int flags, uint mask, out uint attributes);
    void GetCount(out uint count);
    void GetItemAt(uint index, out IShellItem item);
    void EnumItems(out IntPtr items);
}
[ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItem {
    void BindToHandler(IntPtr context, ref Guid handler, ref Guid iid, out IntPtr value);
    void GetParent(out IShellItem parent);
    void GetDisplayName(uint flags, out IntPtr name);
    void GetAttributes(uint mask, out uint attributes);
    void Compare(IShellItem other, uint hint, out int order);
}
