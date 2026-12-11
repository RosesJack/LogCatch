// 原生流式关键词扫描器：固定缓冲、左结合条件、批次确认；非 ASCII 与长行交回 JS
// 保证语义。
#define NOMINMAX
#include <algorithm>
#include <cstring>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
#include <windows.h>
struct Rule {
  std::string text;
  bool all, negate;
};
std::string unhex(const std::wstring &s) {
  std::string r;
  for (size_t i = 0; i + 1 < s.size(); i += 2)
    r.push_back((char)std::stoi(s.substr(i, 2), nullptr, 16));
  return r;
}
void hex(const std::string &s) {
  const char *h = "0123456789abcdef";
  for (unsigned char c : s) {
    std::cout.put(h[c >> 4]);
    std::cout.put(h[c & 15]);
  }
}
int wmain(int argc, wchar_t **argv) {
  std::ios::sync_with_stdio(false);
  std::cin.tie(nullptr);
  if (argc < 4)
    return 2;
  std::ifstream input(argv[1], std::ios::binary);
  if (!input)
    return 2;
  bool sensitive = std::wstring(argv[2]) == L"1";
  std::vector<Rule> rules;
  for (int i = 3; i < argc; i++) {
    std::wstring a = argv[i];
    rules.push_back({unhex(a.substr(2)), a[0] == L'A', a[1] == L'!'});
  }
  std::vector<char> buffer(1024 * 1024);
  std::string line;
  line.reserve(65536);
  uint64_t bytes = 0, count = 0;
  std::string hits;
  hits.reserve(200000);
  auto flush = [&]() {
    if (!hits.empty()) {
      std::cout << "H\t" << hits << "\n";
      hits.clear();
    }
    std::cout << "P\t" << count << '\n' << std::flush;
    std::string ack;
    return bool(std::getline(std::cin, ack));
  };
  auto emit = [&]() {
    ++count;
    std::string text = line;
    if (text.size() >= 3 && text.compare(0, 3, "\xef\xbb\xbf") == 0)
      text.erase(0, 3);
    if (!text.empty() && text.back() == '\r')
      text.pop_back();
    bool ascii = bytes <= 65536 && text.size() <= 16384 &&
                 std::all_of(text.begin(), text.end(),
                             [](unsigned char c) { return c < 128; });
    if (!ascii) {
      std::cout << "V\t" << count << '\t' << bytes << '\t';
      hex(line);
      std::cout << '\n';
    } else {
      if (!sensitive)
        for (char &c : text)
          if (c >= 'A' && c <= 'Z')
            c += 32;
      bool result = false;
      for (size_t i = 0; i < rules.size(); i++) {
        bool hit = text.find(rules[i].text) != std::string::npos;
        if (rules[i].negate)
          hit = !hit;
        result = i == 0         ? hit
                 : rules[i].all ? (result && hit)
                                : (result || hit);
      }
      if (result)
        hits += std::to_string(count) + ",";
    }
    line.clear();
    bytes = 0;
    return count % 20000 != 0 || flush();
  };
  while (input) {
    input.read(buffer.data(), buffer.size());
    const char *at = buffer.data();
    const char *end = at + input.gcount();
    while (at < end) {
      const char *nl = (const char *)std::memchr(at, '\n', end - at);
      const char *stop = nl ? nl : end;
      size_t n = stop - at;
      bytes += n;
      line.append(at, std::min(n, size_t(65536 - line.size())));
      if (nl) {
        if (!emit())
          return 0;
        at = nl + 1;
      } else
        at = end;
    }
  }
  if (input.bad())
    return 2;
  if (bytes && !emit())
    return 0;
  if (!flush())
    return 0;
  std::cout << "D\t" << count << '\n' << std::flush;
  return 0;
}
