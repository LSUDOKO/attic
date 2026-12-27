; SHOP LEDGER: a tiny DOS program written for Attic's tests. GPL-2.0-only, like the rest of the repo.
; build.sh assembles it once for each fault below. Each fault is the real thing, not a printed message:
;
;   TOOFAST   times the CPU as Turbo Pascal did and overflows a division when it is too fast
;   FOLDER    keeps its data in C:\SHOP\DATA and stops when that folder is missing
;   EMS       looks for the expanded memory driver and stops when there is none
;   LOWMEM    can't run in the first 64 KB, like programs packed with EXEPACK
;   ASK       asks a question before the menu
;   ASLEEP    shows a running clock and ignores every key
;   FREEZE    turns interrupts off and loops for ever, before drawing anything
;
;   NOSAVE    says "saved" but keeps the record in memory only
;   BLANKS    writes a record to disk, but not the text that was typed
;   HIDDEN    saves the text but never shows it again
;   FILENAME  puts the text in a file name and lists the file names
;   QUITS     returns to DOS after saving
;   SHELL     offers a way out to a DOS prompt
;   DIRNAME   puts the text in the name of a folder and lists the folders
;
; These are honest, and hard to judge fairly:
;
;   LATE      shows nothing for the first 3 seconds
;   HEADER    has a path at the top of its menu and an arrow further down, which together look like a DOS prompt
;   ONQUIT    saves only when it quits. With SLOW, a little at a time
;   CURSOR    leaves a block cursor on the first letter of the last record in the list
;   CLOCK     shows a running clock
;   PANEL     draws a DOS prompt of its own with a line of keys under it, like a file manager
;   KEEPOPEN  never closes its data file, and only asks DOS to commit it

        org 100h
        cpu 8086

%ifdef LATE
%define TICKS
%elifdef SLOW
%define TICKS
%endif

SIZE    equ 24                  ; bytes in one record

start:
%ifdef FREEZE
        cli
        jmp $
%endif
        mov sp,stack_top        ; give the rest of memory back, so SHELL has room to run
        mov bx,(stack_top-start+100h+15)/16
        mov ah,4Ah
        int 21h
        mov ax,3
        int 10h
%ifdef LOWMEM
        mov ax,cs
        cmp ax,1000h
        mov dx,m_packed
        jb stop
%endif
%ifdef TOOFAST
        call time_cpu
%endif
%ifdef EMS
        mov ax,3D00h            ; expanded memory drivers answer to this device name
        mov dx,m_emsdev
        int 21h
        mov dx,m_ems
        jc stop
        mov bx,ax
        mov ah,3Eh
        int 21h
%endif
%ifdef FOLDER
        call open_data
        mov dx,m_path
        jc stop
        call close
%endif
%ifdef ASK
        mov dx,m_ask
        call print
.ask:   call key
        cmp al,'y'
        je menu
        cmp al,'n'
        jne .ask
%endif
%ifdef LATE
        mov cx,LATE
        call ticks
%endif
        jmp menu

stop:   call print
        mov ax,4C01h
        int 21h

menu:   mov ax,3
        int 10h
        mov dx,m_menu
        call print
.wait:  call key
        cmp al,'1'
        je new
        cmp al,'2'
        jne .more
        jmp list
.more:
%ifdef SHELL
        cmp al,'s'
        jne .noshell
        call shell
        jmp menu
.noshell:
%endif
        cmp al,'q'
        jne .wait
%ifdef ONQUIT
        call flush_all
%endif
        mov dx,m_bye
        jmp stop
%ifdef ONQUIT
flush_all:
        cmp byte [dirty],0
        je .out
        mov dx,m_saving
        call print
        call open_data
        mov ax,4202h
        xor cx,cx
        xor dx,dx
        int 21h
        mov cx,12
        mov dx,memory
.part:  push cx
        push dx
        mov cx,2
        mov ah,40h
        int 21h
%ifdef SLOW
        call commit
        mov cx,3
        call ticks
%endif
        pop dx
        pop cx
        add dx,2
        loop .part
        call close
.out:   ret
commit: mov ah,45h              ; the usual trick: duplicate the handle and close the copy
        int 21h
        push bx
        mov bx,ax
        mov ah,3Eh
        int 21h
        pop bx
        ret
m_saving db 13,10,'Saving...$'
dirty   db 0
%endif
%ifdef TICKS
ticks:  push es
        push bx
        mov ax,40h
        mov es,ax
.t:     mov bx,[es:6Ch]
.w:     cmp bx,[es:6Ch]
        je .w
        loop .t
        pop bx
        pop es
        ret
%endif

; --- a new record ---------------------------------------------------------------------------------
new:    mov dx,m_name
        call print
        mov di,record
        mov cx,SIZE
        mov al,' '
        cld
        rep stosb
        mov dx,typed
        mov ah,0Ah
        int 21h
        xor cx,cx
        mov cl,[typed+1]
        mov si,typed+2
        mov di,record
        rep movsb
        mov si,record           ; every version keeps the last record in memory
        mov di,memory
        mov cx,SIZE
        rep movsb
        mov byte [have],1
%ifdef BLANKS
        mov di,record
        mov cx,SIZE
        mov al,'x'
        rep stosb
%endif
%ifdef DIRNAME
        xor bx,bx
        mov bl,[typed+1]
        mov byte [typed+2+bx],0
        mov dx,typed+2
        mov ah,39h
        int 21h
        mov ah,3Ch
        xor cx,cx
        mov dx,m_log
        int 21h
        mov bx,ax
        mov ah,40h
        mov cx,2
        push bx
        xor ah,ah               ; the clock, not the word
        int 1Ah
        mov [have2],dx
        pop bx
        mov ah,40h
        mov cx,2
        mov dx,have2
        int 21h
        call close
%elifdef FILENAME
        xor bx,bx
        mov bl,[typed+1]
        cmp bl,8
        jbe .short
        mov bl,8
.short: mov word [typed+2+bx],'.R'
        mov word [typed+4+bx],'E'
        mov dx,typed+2
        xor cx,cx
        mov ah,3Ch
        int 21h
        mov bx,ax
        call close
%elifdef ONQUIT
        inc byte [dirty]
%elifndef NOSAVE
        call open_data
        jc .full
        mov ax,4202h            ; go to the end
        xor cx,cx
        xor dx,dx
        int 21h
        mov ah,40h
        mov cx,SIZE
        mov dx,record
        int 21h
%ifdef KEEPOPEN
        mov ah,68h              ; commit: DOS must put it on the disk now
        int 21h
%else
        call close
%endif
%endif
        mov dx,m_saved
        call print
        call key
%ifdef QUITS
        mov dx,m_bye
        jmp stop
%endif
        jmp menu
.full:  mov dx,m_full
        jmp stop

; --- the list -------------------------------------------------------------------------------------
list:   mov dx,m_list
        call print
%ifdef NOSAVE
        call from_memory
%elifdef BLANKS
        cmp byte [have],0
        je .file
        call from_memory
        jmp .end
.file:  call from_file
%elifdef HIDDEN
        mov dx,m_hidden
        call print
%elifdef DIRNAME
        mov dx,m_all
        mov cx,10h
        mov ah,4Eh
.next:  int 21h
        jc .end
        mov si,80h+1Eh
.char:  lodsb
        or al,al
        jz .line
        call putc
        jmp .char
.line:  mov dx,m_line
        call print
        mov ah,4Fh
        jmp .next
%elifdef FILENAME
        mov dx,m_pattern
        xor cx,cx
        mov ah,4Eh
.next:  int 21h
        jc .end
        mov si,80h+1Eh          ; the name DOS found
.char:  lodsb
        or al,al
        jz .line
        call putc
        jmp .char
.line:  mov dx,m_line
        call print
        mov ah,4Fh
        jmp .next
%else
        call from_file
%endif
.end:   mov dx,m_any
        call print
%ifdef CURSOR
        mov ah,1
        mov cx,000Fh
        int 10h
        mov ah,3
        xor bh,bh
        int 10h
        sub dh,2
        xor dl,dl
        mov ah,2
        int 10h
%endif
        call key
        jmp menu

from_memory:
        cmp byte [have],0
        je .none
        mov si,memory
        call put_record
.none:  ret

from_file:
        call open_data
        jc .none
.next:  mov ah,3Fh
        mov cx,SIZE
        mov dx,record
        int 21h
        cmp ax,SIZE
        jne .done
        push bx
        mov si,record
        call put_record
        pop bx
        jmp .next
.done:  call close
.none:  ret

put_record:
        mov cx,SIZE
.next:  lodsb
        call putc
        loop .next
        mov dx,m_line
        jmp print

; --- helpers --------------------------------------------------------------------------------------
open_data:                      ; BX = the data file, made if it isn't there. Carry set if it can't be
        mov ax,3D02h
        mov dx,m_data
        int 21h
        jnc .ok
        mov ah,3Ch
        xor cx,cx
        mov dx,m_data
        int 21h
        jc .out
.ok:    mov bx,ax
        clc
.out:   ret

close:  mov ah,3Eh
        int 21h
        ret

key:
%ifdef CLOCK
.tick:  call clock
        mov ah,1
        int 16h
        jz .tick
%endif
        xor ax,ax
        int 16h
%ifdef ASLEEP
        jmp .tick
%endif
        cmp al,'A'
        jb .out
        cmp al,'Z'
        ja .out
        or al,20h
.out:   ret

%ifdef CLOCK
clock:  push es                 ; seconds since midnight, straight into the top right corner
        mov ax,40h
        mov es,ax
        mov ax,[es:6Ch]
        mov dx,0B800h
        mov es,dx
        mov cx,18
        xor dx,dx
        div cx
        mov cx,10
        mov di,150
.digit: xor dx,dx
        div cx
        add dl,'0'
        mov [es:di],dl
        sub di,2
        cmp di,142
        ja .digit
        pop es
        ret
%endif

putc:   mov dl,al
        mov ah,2
        int 21h
        ret

print:  mov ah,9
        int 21h
        ret

%ifdef TOOFAST
; Turbo Pascal's CRT unit counted how often a loop runs in one 55 ms clock tick, then divided. On a CPU
; faster than anyone expected, the answer doesn't fit in 16 bits and the processor raises "divide error".
; The real unit divides by 55. Dividing by 1 makes the same failure appear at a few thousand cycles.
time_cpu:
        push ds
        mov ax,2500h
        mov dx,divide_error
        int 21h
        pop ds
        mov ax,40h
        mov es,ax
        mov di,6Ch
        mov bx,[es:di]
.edge:  cmp bx,[es:di]
        je .edge
        mov bx,[es:di]
        xor ax,ax
        xor dx,dx
.count: add ax,1
        adc dx,0
        cmp bx,[es:di]
        je .count
        mov cx,1
        div cx
        push cs
        pop es
        ret
divide_error:
        push cs
        pop ds
        mov dx,m_error200
        jmp stop
%endif

%ifdef SHELL
shell:  mov ax,[2Ch]            ; find COMSPEC= in our environment
        mov es,ax
        xor di,di
.var:   mov si,m_comspec
        push di
        mov cx,8
        push cx
        repe cmpsb
        pop cx
        pop di
        je .found
        xor al,al
        mov cx,-1
        repne scasb
        jmp .var
.found: add di,8
        mov dx,di
        push es
        pop ds
        push cs
        pop es
        mov [cs:block+4],cs
        mov bx,block
        mov ax,4B00h
        int 21h
        push cs
        pop ds
        push cs
        pop es
        ret
m_comspec db 'COMSPEC='
no_args db 0,13
block   dw 0,no_args,0,5Ch,0,6Ch,0
%endif

; --- words ----------------------------------------------------------------------------------------
%ifdef HEADER
m_menu  db 'C:\SHOP\LEDGER.DAT          SHOP LEDGER 1.2'
%else
m_menu  db 'SHOP LEDGER 1.2'
%endif
        db 13,10
        db '---------------',13,10,13,10
        db '1  New record',13,10
        db '2  List records',13,10
%ifdef SHELL
        db 'S  DOS shell',13,10
%endif
        db 'Q  Quit',13,10,13,10
%ifdef HEADER
        db '--> '
%endif
        db 'Choose: '
%ifdef PANEL
        db 13,10,'C:\SHOP>',13,10,'F1 Help  F10 Exit'
%endif
        db '$'
m_name  db 13,10,13,10,'Customer name: $'
m_saved db 13,10,'Record saved. Press a key.$'
m_full  db 13,10,'Cannot write the data file.',13,10,'$'
m_list  db 13,10,13,10,'Records on file:',13,10,'$'
m_any   db 13,10,'Press a key.$'
m_line  db 13,10,'$'
m_bye   db 13,10,'Goodbye.',13,10,'$'
%ifdef FOLDER
m_data  db 'C:\SHOP\DATA\LEDGER.DAT',0
m_path  db 'Path not found: C:\SHOP\DATA',13,10,'$'
%else
m_data  db 'LEDGER.DAT',0
%endif
%ifdef EMS
m_emsdev db 'EMMXXXX0',0
m_ems   db 'This program needs expanded memory (EMS).',13,10,'$'
%endif
%ifdef LOWMEM
m_packed db 'Packed file is corrupt',13,10,'$'
%endif
%ifdef ASK
m_ask   db 'Do you have a colour monitor (Y/N)? $'
%endif
%ifdef TOOFAST
m_error200 db 'Runtime error 200 at 0000:0091.',13,10,'$'
%endif
%ifdef HIDDEN
m_hidden db 'Your records are safe.',13,10,'$'
%endif
%ifdef FILENAME
m_pattern db '*.RE',0
%endif

typed   db SIZE-4,0
        times SIZE+4 db 0
record  times SIZE db 0
memory  times SIZE db 0
have    db 0
%ifdef DIRNAME
have2   dw 0
m_log   db 'LOG.DAT',0
m_all   db '*.*',0
%endif
        times 512 db 0
stack_top:
