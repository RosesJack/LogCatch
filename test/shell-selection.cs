// 跨进程激活真实 COM 入口，传入 350 个 Shell item；测试程序只使用临时目录。
using System;
using System.IO;
using System.Runtime.InteropServices;
using Microsoft.Win32;
public static class ShellSelectionTest {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern int SHParseDisplayName(string name, IntPtr context, out IntPtr item, uint mask, out uint attributes);
    [DllImport("shell32.dll")] static extern int SHCreateShellItemArrayFromIDLists(uint count, IntPtr items, out IShellItemArray array);
    [DllImport("ole32.dll")] static extern int CoCreateInstance(ref Guid clsid, IntPtr outer, uint context, ref Guid iid, out IntPtr result);
    [STAThread] public static void Main(string[] args) {
        string classKey = @"Software\Classes\CLSID\{" + args[2] + "}";
        string key = classKey + @"\LocalServer32";
        string previous = null;
        using (var stored = Registry.CurrentUser.OpenSubKey(key)) { if (stored != null) previous = stored.GetValue("") as string; }
        IntPtr array = Marshal.AllocCoTaskMem(350 * IntPtr.Size); var pointers = new IntPtr[350];
        try {
            using (var stored = Registry.CurrentUser.CreateSubKey(key)) stored.SetValue("", "\"" + args[0] + "\"");
            for (int i = 0; i < 350; i++) {
                string file = Path.Combine(args[1], "文件 " + i + ".txt"); File.WriteAllText(file, "test"); uint attributes;
                Marshal.ThrowExceptionForHR(SHParseDisplayName(file, IntPtr.Zero, out pointers[i], 0, out attributes));
                Marshal.WriteIntPtr(array, i * IntPtr.Size, pointers[i]);
            }
            IShellItemArray items; Marshal.ThrowExceptionForHR(SHCreateShellItemArrayFromIDLists(350, array, out items));
            Console.WriteLine("Shell items ready; activating COM server");
            Guid clsid = new Guid(args[2]), iid = typeof(IExecuteCommand).GUID; IntPtr instance;
            Marshal.ThrowExceptionForHR(CoCreateInstance(ref clsid, IntPtr.Zero, 4, ref iid, out instance));
            object command = Marshal.GetObjectForIUnknown(instance); Marshal.Release(instance);
            Console.WriteLine("COM instance ready; setting selection");
            ((IObjectWithSelection)command).SetSelection(items);
            Console.WriteLine("Executing selected files");
            ((IExecuteCommand)command).Execute();
            Marshal.ReleaseComObject(command); Marshal.ReleaseComObject(items);
        } catch (Exception error) { Console.WriteLine("ERROR HRESULT " + error.HResult.ToString("X8") + " at " + error.GetType().Name); if (error is FileNotFoundException) Console.WriteLine(((FileNotFoundException)error).FileName); Environment.ExitCode = 1; } finally {
            foreach (var pointer in pointers) if (pointer != IntPtr.Zero) Marshal.FreeCoTaskMem(pointer);
            Marshal.FreeCoTaskMem(array);
            if (previous == null) Registry.CurrentUser.DeleteSubKeyTree(classKey, false);
            else using (var stored = Registry.CurrentUser.CreateSubKey(key)) stored.SetValue("", previous);
        }
    }
}
