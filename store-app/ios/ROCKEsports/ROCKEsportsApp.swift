import SwiftUI
import SafariServices
import UserNotifications

private let website = "https://rockesprortsofficial-dot.github.io/ROCK_ESPORTS.NPL/?app=1"
struct Match: Codable, Identifiable { var id = UUID(); var title = ""; var mode = "TDM"; var date = Date().addingTimeInterval(3600); var score = ""; var notes = "" }
struct BrowserPage: Identifiable { let id = UUID(); let url: URL }
struct Browser: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController { SFSafariViewController(url: url) }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
@main struct ROCKEsportsApp: App {
    var body: some Scene { WindowGroup { Home() } }
}
struct Home: View {
    @AppStorage("rock-private-planner-v1") private var stored = Data()
    @State private var matches: [Match] = []
    @State private var editing: Match?
    @State private var browser: BrowserPage?
    @State private var status = ""
    @State private var deletion: Match?
    @State private var removeConfirm = false
    private let links = [("Tournament","tournament"),("Register","registration"),("TDM groups","tdm-group-division"),("Classic groups","group-division"),("WOW groups","wow-tournament"),("Results","results"),("Live Broadcast","live-broadcast"),("Community","rockCommunityFeed"),("Notifications","notifications"),("Member Messenger","rock-meeting-room"),("Official contact","contact")]
    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(spacing:8) { Image("RockLogo").resizable().scaledToFit().frame(width:80,height:80).accessibilityLabel("ROCK ESPORTS logo"); Text("ROCK ESPORTS").font(.title.bold()); Text("Tournament hub • Match planner").foregroundStyle(.secondary) }.frame(maxWidth:.infinity)
                }
                Section("Official website") {
                    ForEach(links.indices,id:\.self) { index in let link=links[index]; Button(link.0) { if let url=URL(string:website+"#"+link.1) { browser=BrowserPage(url:url) } } }
                    Text("Website sections use Safari. Website accounts and permissions are separate.").font(.footnote)
                }
                Section("My match planner • Offline") {
                    Text("Private to this device. Not published to the website.").font(.footnote)
                    Button("Add match") { editing=Match() }
                    if matches.isEmpty { Text("No saved matches yet").foregroundStyle(.secondary) }
                    ForEach(matches) { match in
                        VStack(alignment:.leading,spacing:8) {
                            Text(match.title+" • "+match.mode).font(.headline)
                            Text(match.date.formatted(date:.abbreviated,time:.shortened))
                            if !match.score.isEmpty { Text(match.score) }
                            if !match.notes.isEmpty { Text(match.notes) }
                            Button("Edit match") { editing=match }.buttonStyle(.bordered)
                            Button("Set local reminder") { remind(match) }.buttonStyle(.bordered)
                            Button("Delete local match",role:.destructive) { deletion=match;removeConfirm=true }.buttonStyle(.borderless)
                        }.padding(.vertical,4)
                    }
                    if !status.isEmpty { Text(status).font(.footnote) }
                }
            }.navigationTitle("ROCK").navigationBarTitleDisplayMode(.inline).tint(.cyan)
        }
        .preferredColorScheme(.dark)
        .onAppear { if let decoded=try? JSONDecoder().decode([Match].self,from:stored) { matches=decoded } }
        .sheet(item:$browser) { Browser(url:$0.url) }
        .sheet(item:$editing) { match in Editor(match:match) { changed in
            if let index=matches.firstIndex(where:{$0.id==changed.id}) { matches[index]=changed;UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers:[changed.id.uuidString]) } else { matches.append(changed) }
            save()
        } }
        .confirmationDialog("Delete this private match?",isPresented:$removeConfirm,titleVisibility:.visible) {
            Button("Delete",role:.destructive) { if let m=deletion { matches.removeAll{$0.id==m.id};UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers:[m.id.uuidString]);save() } }
            Button("Cancel",role:.cancel) {}
        }
    }
    private func save() { if let data=try? JSONEncoder().encode(matches) { stored=data } }
    private func remind(_ m:Match) {
        let seconds=m.date.timeIntervalSinceNow-300
        guard seconds>0 else { status="Choose a time at least five minutes ahead.";return }
        let center=UNUserNotificationCenter.current()
        center.requestAuthorization(options:[.alert,.sound]) { allowed,_ in
            guard allowed else { DispatchQueue.main.async { status="Reminders not enabled." };return }
            let content=UNMutableNotificationContent();content.title="ROCK match reminder";content.body=m.title+" • "+m.mode;content.sound = .default
            let request=UNNotificationRequest(identifier:m.id.uuidString,content:content,trigger:UNTimeIntervalNotificationTrigger(timeInterval:max(1,seconds),repeats:false))
            center.add(request) { error in DispatchQueue.main.async { status=error==nil ? "Reminder scheduled five minutes before the match." : "Reminder could not be scheduled." } }
        }
    }
}
struct Editor: View {
    @Environment(\.dismiss) private var dismiss
    @State var match: Match
    let onSave:(Match)->Void
    var body: some View {
        NavigationStack {
            Form {
                TextField("Match name",text:$match.title)
                Picker("Mode",selection:$match.mode) { ForEach(["TDM","CLASSIC","WOW"],id:\.self) { Text($0) } }
                DatePicker("Date and time",selection:$match.date)
                TextField("Score (optional)",text:$match.score)
                TextField("Notes",text:$match.notes,axis:.vertical).lineLimit(3...6)
            }.navigationTitle("Private match").toolbar {
                ToolbarItem(placement:.cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement:.confirmationAction) { Button("Save") {
                    match.title=String(match.title.trimmingCharacters(in:.whitespacesAndNewlines).prefix(100));match.score=String(match.score.prefix(60));match.notes=String(match.notes.prefix(500));onSave(match);dismiss()
                }.disabled(match.title.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty) }
            }
        }
    }
}
