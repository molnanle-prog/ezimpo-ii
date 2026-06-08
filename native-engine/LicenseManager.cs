using System;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Management;
using Microsoft.Win32;
using System.Net.NetworkInformation;
using System.Linq;

namespace EzImpoEngine
{
    public static class LicenseManager
    {
        private static readonly string SECRET_SALT = "EzImpo_Secure_Handshake_Token_v3_X9Z";
        private static readonly string GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxFWYTfEQN0dh8MelBk00ki2JAYbLXkCax47N4O0YQqhqqaykmKfzIkk9GfKucsAzuANg/exec";

        private static string GetMacAddress()
        {
            try
            {
                var macAddr = NetworkInterface.GetAllNetworkInterfaces()
                    .Where(nic => nic.OperationalStatus == OperationalStatus.Up && nic.NetworkInterfaceType != NetworkInterfaceType.Loopback)
                    .Select(nic => nic.GetPhysicalAddress().ToString())
                    .FirstOrDefault();
                
                if (!string.IsNullOrEmpty(macAddr))
                {
                    return string.Join(":", Enumerable.Range(0, macAddr.Length / 2).Select(i => macAddr.Substring(i * 2, 2))).ToUpper();
                }
            }
            catch { }
            return "NO-MAC";
        }

        private static string GetMachineGuid()
        {
            try
            {
                using (RegistryKey localMachineX64View = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
                {
                    using (RegistryKey rk = localMachineX64View.OpenSubKey(@"SOFTWARE\Microsoft\Cryptography"))
                    {
                        if (rk != null)
                        {
                            object guid = rk.GetValue("MachineGuid");
                            if (guid != null) return guid.ToString().ToLower();
                        }
                    }
                }
            }
            catch { }
            return "NO-GUID";
        }

        private static string GetBiosUuid()
        {
            try
            {
                using (ManagementClass mc = new ManagementClass("Win32_ComputerSystemProduct"))
                {
                    foreach (ManagementObject mo in mc.GetInstances())
                    {
                        return mo["UUID"].ToString();
                    }
                }
            }
            catch { }
            return "WIN-NO-UUID";
        }

        public static string GetMachineId(string contactSalt = "")
        {
            string osGuid = GetMachineGuid();
            string biosUuid = GetBiosUuid();
            string mac = GetMacAddress();
            string hostname = Environment.MachineName;

            string cleanOsGuid = new string(osGuid.Where(char.IsLetterOrDigit).ToArray()).ToLower();
            string cleanBiosUuid = new string(biosUuid.Where(char.IsLetterOrDigit).ToArray()).ToLower();
            string cleanHostname = new string(hostname.Where(char.IsLetterOrDigit).ToArray()).ToLower();
            
            string cleanContact = new string((contactSalt ?? "").Where(char.IsDigit).ToArray());
            string contactInfo = "GENERIC";
            if (!string.IsNullOrEmpty(cleanContact))
            {
                using (MD5 md5 = MD5.Create())
                {
                    byte[] hashBytes = md5.ComputeHash(Encoding.UTF8.GetBytes(cleanContact));
                    contactInfo = BitConverter.ToString(hashBytes).Replace("-", "").ToLower().Substring(0, 8);
                }
            }

            string finalSeed = $"{cleanOsGuid}_{cleanBiosUuid}_{cleanHostname}_{contactInfo}";
            
            if (cleanOsGuid.Length < 5 || cleanBiosUuid.Length < 5)
            {
                finalSeed = $"FALLBACK_{new string(mac.Where(char.IsLetterOrDigit).ToArray())}";
            }

            string combined = $"EzV3_ULTRA_{finalSeed}";
            
            using (SHA256 sha256 = SHA256.Create())
            {
                byte[] hashBytes = sha256.ComputeHash(Encoding.UTF8.GetBytes(combined));
                return BitConverter.ToString(hashBytes).Replace("-", "").ToUpper().Substring(0, 32);
            }
        }

        private static string Encrypt(object data)
        {
            string jsonStr = JsonSerializer.Serialize(data);
            // AES-GCM or AES-CBC
            // To be completely compatible with CryptoJS.AES.encrypt(jsonStr, SECRET_SALT),
            // it's actually extremely complex (OpenSSL EVP_BytesToKey).
            // Since we are taking over both encrypt and decrypt in C#, we don't need JS compatibility!
            // We'll use a simple AES-CBC with a PBKDF2 derived key.
            using (Aes aes = Aes.Create())
            {
                using (var deriveBytes = new Rfc2898DeriveBytes(SECRET_SALT, Encoding.UTF8.GetBytes("EzImpoSalt!"), 1000, HashAlgorithmName.SHA256))
                {
                    aes.Key = deriveBytes.GetBytes(32);
                    aes.IV = deriveBytes.GetBytes(16);
                }

                using (MemoryStream ms = new MemoryStream())
                {
                    using (CryptoStream cs = new CryptoStream(ms, aes.CreateEncryptor(), CryptoStreamMode.Write))
                    {
                        byte[] bytes = Encoding.UTF8.GetBytes(jsonStr);
                        cs.Write(bytes, 0, bytes.Length);
                    }
                    return Convert.ToBase64String(ms.ToArray());
                }
            }
        }

        private static string Decrypt(string cipherText)
        {
            try
            {
                byte[] cipherBytes = Convert.FromBase64String(cipherText);
                // Try C# Decrypt first
                using (Aes aes = Aes.Create())
                {
                    using (var deriveBytes = new Rfc2898DeriveBytes(SECRET_SALT, Encoding.UTF8.GetBytes("EzImpoSalt!"), 1000, HashAlgorithmName.SHA256))
                    {
                        aes.Key = deriveBytes.GetBytes(32);
                        aes.IV = deriveBytes.GetBytes(16);
                    }

                    using (MemoryStream ms = new MemoryStream(cipherBytes))
                    {
                        using (CryptoStream cs = new CryptoStream(ms, aes.CreateDecryptor(), CryptoStreamMode.Read))
                        {
                            using (StreamReader sr = new StreamReader(cs))
                            {
                                return sr.ReadToEnd();
                            }
                        }
                    }
                }
            }
            catch
            {
                return null;
            }
        }

        public static bool VerifyLicenseInternal(string licensePath)
        {
            try
            {
                if (!File.Exists(licensePath)) return false;

                string fileContent = File.ReadAllText(licensePath);
                using (JsonDocument doc = JsonDocument.Parse(fileContent))
                {
                    var root = doc.RootElement;
                    string dataStr = root.GetProperty("data").GetString();
                    string decryptedJson = Decrypt(dataStr);
                    if (decryptedJson == null) return false;

                    using (JsonDocument dDoc = JsonDocument.Parse(decryptedJson))
                    {
                        var dRoot = dDoc.RootElement;
                        string fileHwid = dRoot.GetProperty("hwid").GetString();
                        string contact = dRoot.TryGetProperty("contact", out var c) ? c.GetString() : "";
                        string currentHwid = GetMachineId(contact);

                        if (fileHwid != currentHwid) return false;

                        if (dRoot.TryGetProperty("expiry", out var expElem) && expElem.ValueKind == JsonValueKind.Number)
                        {
                            long expiry = expElem.GetInt64();
                            if (expiry > 0 && expiry < DateTimeOffset.UtcNow.ToUnixTimeMilliseconds())
                                return false;
                        }

                        return true;
                    }
                }
            }
            catch
            {
                return false;
            }
        }

        public static async Task HandleCommand(string[] args)
        {
            if (args.Length < 2) return;
            string action = args[1];

            try
            {
                if (action == "--get-hwid")
                {
                    string contact = args.Length > 2 ? args[2] : "";
                    var result = new { hwid = GetMachineId(contact) };
                    Console.WriteLine(JsonSerializer.Serialize(result));
                }
                else if (action == "--check-status")
                {
                    // EzImpoEngine.exe --check-status <key> <version> <contact>
                    string key = args[2];
                    string version = args[3];
                    string contact = args.Length > 4 ? args[4] : "";
                    
                    string hwid = GetMachineId(contact);
                    var payload = new
                    {
                        action = "checkStatusAndVersion",
                        key = key,
                        machineId = hwid,
                        progName = "EzImpo",
                        progVer = version,
                        version = version,
                        token = SECRET_SALT,
                        _t = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds().ToString()
                    };

                    using (HttpClient client = new HttpClient())
                    {
                        var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
                        var response = await client.PostAsync(GOOGLE_SCRIPT_URL, content);
                        var rawText = await response.Content.ReadAsStringAsync();
                        Console.WriteLine(rawText);
                    }
                }
                else if (action == "--activate")
                {
                    // EzImpoEngine.exe --activate <key> <company> <userName> <pin> <contact> <forceMove> <version> <savePath>
                    string key = args[2];
                    string company = args[3];
                    string userName = args[4];
                    string pin = args[5];
                    string contact = args[6];
                    string forceMove = args[7];
                    string version = args[8];
                    string savePath = args[9];

                    string hwid = GetMachineId(contact);
                    var payload = new
                    {
                        action = "verify",
                        key = key,
                        pin = pin,
                        machineId = hwid,
                        progName = "EzImpo",
                        version = version,
                        progVer = version,
                        token = SECRET_SALT,
                        forceMove = forceMove,
                        userInfo = new { company = company, name = userName, contact = contact },
                        _t = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds().ToString()
                    };

                    using (HttpClient client = new HttpClient())
                    {
                        var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
                        var response = await client.PostAsync(GOOGLE_SCRIPT_URL, content);
                        var rawText = await response.Content.ReadAsStringAsync();
                        
                        try
                        {
                            using (JsonDocument doc = JsonDocument.Parse(rawText))
                            {
                                var root = doc.RootElement;
                                
                                JsonElement dataElem;
                                if (root.TryGetProperty("payload", out var payloadElem)) {
                                    dataElem = payloadElem;
                                } else {
                                    dataElem = root;
                                }

                                string resResult = dataElem.TryGetProperty("result", out var resResultElem) ? resResultElem.GetString() : "";
                                bool resValid = dataElem.TryGetProperty("valid", out var resValidElem) && resValidElem.GetBoolean();

                                if (resResult == "success" || resValid)
                                {
                                    var innerData = dataElem.TryGetProperty("data", out var d) ? d : default;
                                    string resKey = innerData.ValueKind != JsonValueKind.Undefined && innerData.TryGetProperty("key", out var k) ? k.GetString() : key;
                                    long? expiry = innerData.ValueKind != JsonValueKind.Undefined && innerData.TryGetProperty("expiryDate", out var exp) && exp.ValueKind == JsonValueKind.Number ? exp.GetInt64() : (long?)null;

                                    var licenseData = new
                                    {
                                        key = resKey,
                                        hwid = hwid,
                                        company = company,
                                        userName = userName,
                                        contact = contact,
                                        pinLen = pin?.Length ?? 0,
                                        expiry = expiry,
                                        product = "EzImpo_Suite",
                                        activatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                                    };

                                    var fileContainer = new
                                    {
                                        version = "1.0",
                                        created = DateTime.UtcNow.ToString("O"),
                                        data = Encrypt(licenseData)
                                    };

                                    string encryptedJson = JsonSerializer.Serialize(fileContainer);
                                    File.WriteAllText(savePath + ".tmp", encryptedJson);
                                    if (File.Exists(savePath)) File.Delete(savePath);
                                    File.Move(savePath + ".tmp", savePath);

                                    var outObj = new { success = true, valid = true, data = licenseData };
                                    Console.WriteLine(JsonSerializer.Serialize(outObj));
                                    return;
                                }
                            }
                        }
                        catch { }

                        Console.WriteLine(rawText);
                    }
                }
                else if (action == "--verify-offline")
                {
                    // EzImpoEngine.exe --verify-offline <licensePath>
                    string licensePath = args[2];
                    if (!File.Exists(licensePath))
                    {
                        Console.WriteLine(JsonSerializer.Serialize(new { isValid = false, msg = "File not found" }));
                        return;
                    }

                    string fileContent = File.ReadAllText(licensePath);
                    using (JsonDocument doc = JsonDocument.Parse(fileContent))
                    {
                        var root = doc.RootElement;
                        string dataStr = root.GetProperty("data").GetString();
                        string decryptedJson = Decrypt(dataStr);
                        if (decryptedJson == null)
                        {
                            // If it fails to decrypt, it might be the old CryptoJS encryption from Node.js!
                            // We should handle migration. But for now, we return invalid.
                            Console.WriteLine(JsonSerializer.Serialize(new { isValid = false, msg = "Decryption failed or legacy format. Please reactivate." }));
                            return;
                        }

                        using (JsonDocument dDoc = JsonDocument.Parse(decryptedJson))
                        {
                            var dRoot = dDoc.RootElement;
                            string fileHwid = dRoot.GetProperty("hwid").GetString();
                            string contact = dRoot.TryGetProperty("contact", out var c) ? c.GetString() : "";
                            string currentHwid = GetMachineId(contact);

                            if (fileHwid != currentHwid)
                            {
                                Console.WriteLine(JsonSerializer.Serialize(new { isValid = false, msg = "HWID mismatch" }));
                                return;
                            }

                            if (dRoot.TryGetProperty("expiry", out var expElem) && expElem.ValueKind == JsonValueKind.Number)
                            {
                                long expiry = expElem.GetInt64();
                                if (expiry > 0 && expiry < DateTimeOffset.UtcNow.ToUnixTimeMilliseconds())
                                {
                                    Console.WriteLine(JsonSerializer.Serialize(new { isValid = false, msg = "License expired" }));
                                    return;
                                }
                            }

                            // Pass the decrypted data back
                            var outObj = new { isValid = true, msg = "Success", data = JsonSerializer.Deserialize<object>(decryptedJson) };
                            Console.WriteLine(JsonSerializer.Serialize(outObj));
                        }
                    }
                }
                else if (action == "--log-startup")
                {
                    // EzImpoEngine.exe --log-startup <hwid> <userName> <company> <contact> <status> <version>
                    if (args.Length < 8) return;
                    string hwid = args[2];
                    string userName = args[3];
                    string company = args[4];
                    string contact = args[5];
                    string status = args[6];
                    string version = args[7];

                    var payload = new
                    {
                        action = "log_startup",
                        token = SECRET_SALT,
                        machineId = hwid,
                        userName = userName,
                        company = company,
                        contact = contact,
                        status = status,
                        progVer = version,
                        version = version,
                        progName = "EzImpo",
                        _t = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds().ToString()
                    };

                    using (HttpClient client = new HttpClient())
                    {
                        var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
                        await client.PostAsync(GOOGLE_SCRIPT_URL, content);
                        Console.WriteLine(JsonSerializer.Serialize(new { success = true }));
                    }
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine(JsonSerializer.Serialize(new { success = false, error = ex.Message }));
            }
        }
    }
}
