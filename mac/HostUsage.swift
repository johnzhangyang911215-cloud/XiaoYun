import Foundation
import Darwin

/// Whole-machine CPU busy time and an estimate of physical memory in use.
/// Read counters on the existing status queue. Never enumerate apps or processes.
struct HostUsage {
    struct Ticks {
        let user,system,idle,nice:UInt32
        func usage(since old:Ticks)->Int? {
            // Mach CPU counters wrap independently. Sum the deltas as 64-bit integers.
            let busy=UInt64(user &- old.user) + UInt64(system &- old.system) + UInt64(nice &- old.nice)
            let total=busy + UInt64(idle &- old.idle)
            guard total>0 else{return nil}
            return Int((busy*100+total/2)/total)
        }
    }
    private var prior:Ticks?
    private var last:TimeInterval?
    private var cached:(cpu:Int?,ram:Int?)=(nil,nil)

    static func memory(anonymous:Int64, wired:Int64, compressed:Int64, purgeable:Int64, pages:Int64)->Int? {
        guard pages>0 else{return nil}
        let used=max(0,anonymous-purgeable)+wired+compressed
        return Int((min(pages,max(0,used))*100+pages/2)/pages)
    }
    private static func ticks(_ host:host_t)->Ticks? {
        var cpu=host_cpu_load_info_data_t()
        var n=mach_msg_type_number_t(MemoryLayout.size(ofValue:cpu)/MemoryLayout<integer_t>.stride)
        let size=Int(n)
        let result=withUnsafeMutablePointer(to:&cpu){ptr in
            ptr.withMemoryRebound(to:integer_t.self,capacity:size){
                host_statistics(host,HOST_CPU_LOAD_INFO,$0,&n)
            }
        }
        guard result==KERN_SUCCESS,Int(n)==size else{return nil}
        let t=cpu.cpu_ticks
        return Ticks(user:t.0,system:t.1,idle:t.2,nice:t.3)
    }
    private static func physical(_ host:host_t)->Int? {
        var vm=vm_statistics64_data_t()
        var n=mach_msg_type_number_t(MemoryLayout.size(ofValue:vm)/MemoryLayout<integer_t>.stride)
        let size=Int(n)
        let result=withUnsafeMutablePointer(to:&vm){ptr in
            ptr.withMemoryRebound(to:integer_t.self,capacity:size){
                host_statistics64(host,HOST_VM_INFO64,$0,&n)
            }
        }
        guard result==KERN_SUCCESS,Int(n)==size,vm_kernel_page_size>0 else{return nil}
        // Exclude file-backed caches. Use resident compressor pages and the kernel
        // page size. Rosetta reports a smaller page size for the translated process.
        return memory(anonymous:Int64(vm.internal_page_count),wired:Int64(vm.wire_count),
                      compressed:Int64(vm.compressor_page_count),purgeable:Int64(vm.purgeable_count),
                      pages:Int64(ProcessInfo.processInfo.physicalMemory)/Int64(vm_kernel_page_size))
    }
    mutating func read(enabled:Bool=true,now:TimeInterval=Date.timeIntervalSinceReferenceDate)->(cpu:Int?,ram:Int?) {
        if !enabled {self=HostUsage();return (nil,nil)}
        if let last=last {
            let interval=now-last
            if interval>=0 && interval<2 {return cached}
            if interval<0 || interval>10 {prior=nil}
        }
        self.last=now
        let host=mach_host_self()
        defer {mach_port_deallocate(mach_task_self_,host)}
        let current=Self.ticks(host)
        cached=(prior.flatMap{current?.usage(since:$0)},Self.physical(host))
        prior=current
        return cached
    }
}
