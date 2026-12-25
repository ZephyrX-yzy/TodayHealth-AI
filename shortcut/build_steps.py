"""Create an unsigned, secret-free iOS 27 draft and a separate macOS signing kit."""
import plistlib, re, sys, uuid, zipfile
from pathlib import Path

host = sys.argv[1]
assert re.fullmatch(r"https://todayhealth-ai\.[a-z0-9-]+\.workers\.dev", host)
actions = []
storage = dict(WFStoredContentKey="TodayHealth.steps.v1", WFStoredContentGlobalValue=False)

def uid():
    return str(uuid.uuid4()).upper()

def add(action, **params):
    ident = uid()
    actions.append(dict(WFWorkflowActionIdentifier="is.workflow.actions." + action,
                        WFWorkflowActionParameters=dict(UUID=ident, **params)))
    return ident

def typed(kind, value):
    return dict(WFSerializationType=kind, Value=value)

def ref(key):
    if key == "Repeat Item":
        return dict(Type="Variable", VariableName=key)
    return dict(Type="ActionOutput", OutputUUID=key)

def var(key):
    return typed("WFTextTokenAttachment", ref(key))

def text(value="", key=None):
    data = {"string": value}
    if key:
        data["attachmentsByRange"] = {"{%d, 1}" % len(value): ref(key)}
        data["string"] += "\ufffc"
    return typed("WFTextTokenString", data)

def field(name, value):
    return typed("WFDictionaryFieldValue", dict(WFDictionaryFieldValueItems=[
        dict(WFItemType=0, WFKey=text(name), WFValue=value)]))

def post(path, name, value, key=None):
    params = dict(WFURL=host + "/" + path, WFHTTPMethod="POST",
                  WFHTTPBodyType="JSON", WFJSONValues=field(name, value))
    if key:
        params["WFHTTPHeaders"] = field("Authorization", text("Bearer ", key))
    return add("downloadurl", **params)

def prop(obj, name):
    return add("getvalueforkey", WFInput=var(obj), WFDictionaryKey=name,
               WFGetDictionaryValueType="Value")

def test(key, condition, value=None):
    group = uid()
    args = {} if value is None else dict(WFConditionalActionString=value)
    add("conditional", GroupingIdentifier=group, WFControlFlowMode=0,
        WFCondition=condition, WFInput=dict(Type="Variable", Variable=var(key)), **args)
    return group

def end(group):
    add("conditional", GroupingIdentifier=group, WFControlFlowMode=2)

def stop(message):
    add("notification", WFNotificationActionTitle="TodayHealth", WFNotificationActionBody=message)
    add("exit")

def require(value, message):
    empty = test(value, 101)
    stop(message)
    end(empty)

def detail(item, name):
    return add("properties.health.quantity", WFContentItemPropertyName=name, WFInput=var(item))

# Never ask for a code during an ordinary run. Only an explicit 401 invalidates storage.
saved = add("getstoredcontent", **storage)
exists = test(saved, 100)
check = post("status", "state", text("check"), saved)
error = prop(check, "error")
revoked = test(add("gettext", WFTextActionText=text(key=error)), 4, "401")
add("deletestoredcontent", **storage)
add("conditional", GroupingIdentifier=revoked, WFControlFlowMode=1)
require(prop(check, "ready"), "暂时无法验证设备，请稍后重试。")
end(revoked)
end(exists)

new = test(add("getstoredcontent", **storage), 101)
code = add("ask", WFInputType="Text", WFAskActionPrompt="输入 TodayHealth 一次性配对码（不是登录密钥）",
           WFAskActionAllowsMultipleLines=False)
require(code, "未配对。")
response = post("exchange", "code", text(key=code))
credential = prop(response, "key")
require(credential, "配对失败，请在网站重新生成配对码。")
add("setstoredcontent", WFInput=text(key=credential), **storage)
end(new)
device = add("getstoredcontent", **storage)
require(device, "指令私有存储不可用，未读取步数。")

def predicate(name, op, values):
    return dict(Bounded=True, Removable=False, Property=name, Operator=op, Values=values)

query = typed("WFContentPredicateTableTemplate", dict(
    WFActionParameterFilterPrefix=1, WFContentPredicateBoundedDate=False,
    WFActionParameterFilterTemplates=[
        predicate("Type", 4, dict(Enumeration=typed("WFStringSubstitutableState", "Steps"))),
        predicate("Start Date", 1002, dict(Number="7", Unit=16))]))
samples = add("filter.health.quantity", WFContentItemFilter=query,
              WFContentItemLimitEnabled=False, WFContentItemSortProperty="Start Date",
              WFContentItemSortOrder="Oldest First")
empty = test(samples, 101)
post("status", "state", text("empty"), device)
stop("未读取到步数，请解锁并检查健康权限。")
end(empty)
first = add("getitemfromlist", WFItemSpecifier="First Item", WFInput=var(samples))
source = detail(first, "Source")
require(source, "无法区分步数来源，未上传。")
loop = uid()
add("repeat.each", WFControlFlowMode=0, GroupingIdentifier=loop, WFInput=var(samples))
match = test(add("gettext", WFTextActionText=text(key=detail("Repeat Item", "Source"))),
             4, text(key=source))
detail("Repeat Item", "Value")
add("conditional", GroupingIdentifier=match, WFControlFlowMode=1)
add("nothing")
end(match)
values = add("repeat.each", WFControlFlowMode=2, GroupingIdentifier=loop)
require(values, "没有匹配的步数，未上传。")
total = add("statistics", WFStatisticsOperation="Sum", WFInput=var(values))
require(total, "无法计算步数。")
result = post("steps", "steps", text(key=total), device)
message = prop(result, "message")
require(message, "同步未完成。请检查网络，解锁后重新运行。")
add("notification", WFNotificationActionTitle="TodayHealth", WFNotificationActionBody=text(key=message))
add("nothing")

draft = dict(WFWorkflowActions=actions, WFWorkflowName="TodayHealth",
             WFWorkflowIcon=dict(WFWorkflowIconStartColor=946986751, WFWorkflowIconGlyphNumber=61440),
             WFWorkflowTypes=[], WFWorkflowImportQuestions=[], WFWorkflowInputContentItemClasses=[],
             WFWorkflowOutputContentItemClasses=[], WFWorkflowMinimumClientVersion=900,
             WFWorkflowMinimumClientVersionString="900")
binary = plistlib.dumps(draft, fmt=plistlib.FMT_BINARY)
assert plistlib.loads(binary) == draft
assert not re.search(rb"[a-fA-F0-9]{64}", binary)
seen, stack = set(), []
for a in actions:
    p = a["WFWorkflowActionParameters"]
    assert p["UUID"] not in seen
    for target in re.findall(r"'OutputUUID': '([^']+)'", str(p)):
        assert target in seen
    seen.add(p["UUID"])
    if "WFControlFlowMode" in p:
        group = p["GroupingIdentifier"]
        if p["WFControlFlowMode"] == 0:
            stack.append(group)
        else:
            assert group == stack[-1]
            if p["WFControlFlowMode"] == 2:
                stack.pop()
    if "WFURL" in p:
        assert p["WFURL"] in [host + "/" + x for x in ["exchange", "steps", "status"]]
        assert ("WFHTTPHeaders" in p) == (not p["WFURL"].endswith("/exchange"))
assert not stack
with zipfile.ZipFile(Path(sys.argv[2]), "w", zipfile.ZIP_DEFLATED) as kit:
    kit.writestr("TodayHealth-Mac/Source/TodayHealth.shortcut", binary)
    command = zipfile.ZipInfo("TodayHealth-Mac/Sign.command")
    command.create_system = 3
    command.external_attr = 0o100755 << 16
    kit.writestr(command, b'''#!/bin/zsh
set -eu
cd "$(dirname "$0")"
test ! -e TodayHealth.shortcut || { echo "Output exists. Use a fresh folder."; exit 1; }
/usr/bin/shortcuts sign --mode anyone --input Source/TodayHealth.shortcut --output TodayHealth.shortcut
/usr/bin/open -R "$PWD/TodayHealth.shortcut"
''')
print("Unsigned Mac kit only:", len(seen), "actions, checked variables, branches and destination allowlist")
